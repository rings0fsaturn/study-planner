---
name: verify-sync-protocol
description: Model-check the local-first sync protocol in apps/app/src/sync/SyncEngine.ts with TLA+. Use when changing flush, snapshot, checkpoint, restore, lastPulledId, sync_meta, or sync_queue, when reviewing any change that can reorder remote event history, or before trusting a fresh-device restore.
---

# Verify the sync protocol

## The properties

1. A fresh-device restore appends each remote event at most once.
2. A snapshot contains every remote row at or below its `asOfRemoteId`.

The first harm is duplicate history on the new device.
A duplicated event double-counts in anything that counts event rows, because `pullAndMerge` deduplicates only `SessionLogged` (by `sessionId`), not other kinds.
The second harm is lost history: a cursor moved past a row the snapshot omits means that row is never pulled again.

## Run it

```bash
tools/formal/sync-protocol/run.sh
```

Expected output:

```
conformance: saveSnapshot pulls before reading the payload, so PullBeforeSnapshot=TRUE matches
current code: pass

regression control (no pull before snapshot): expected violation reproduced
...
log: ...
```

The script exits nonzero if either expectation breaks.

- `current.cfg` models the code as written today and must pass.
- `regression.cfg` is the negative control: the pre-fix snapshot, which cannot satisfy property 1.
  It must still fail, which is what proves the check is not vacuous.

TLA+ 1.8.0 is pinned by URL and SHA-256 in the script and cached under `$XDG_CACHE_HOME/study-tracker-formal`.
It needs a Java runtime (Java 21 works) and nothing else.

Read any violated run with the pstack `/statechart` skill.
It turns the counterexample into the shortest path in plain words.

## Current verdict

Verified against `SyncEngine.ts` in the F1 fix commit, whose parent is `988c2ce`.

F1 was a duplicated history on a fresh-device restore, and it is fixed.
The fix is that `saveSnapshot` pulls the delta before it reads the payload (`SyncEngine.ts:382` before `:385`), so the snapshot's cursor covers every row it contains.
`pullAndMerge` also gained an in-flight guard (`SyncEngine.ts:272`), because the snapshot is now a second concurrent caller and two overlapping pulls appended the same foreign rows twice.

The pre-fix counterexample, kept as the regression control:

1. `logEvent` appends an event locally and queues it.
2. `doFlushQueue` inserts it and calls `.insert(records).select()`, but bound only `{ error }`, so the assigned remote ids were discarded and `lastPulledId` stayed where it was.
3. `saveSnapshot` wrote every local event with `asOfRemoteId = lastPulledId`, so a new user's snapshot claimed `asOfRemoteId = 0` while holding their whole history.
4. A second device restored the blob, set `lastPulledId` to `0`, then `pullAndMerge` fetched every event with `id > 0` and appended them all again.

Do not "fix" this by advancing `lastPulledId` to the ids returned by the insert.
Another device can insert between the old cursor and those ids, and skipping that row loses history.
The model checks that too, through `ForeignWrite` and `SnapshotCursorCoveredByContents`.
Pulling the delta is what makes both properties hold.

## What the model covers

| Model action | Code path |
|---|---|
| `Write` | `SyncEngine.logEvent` (`SyncEngine.ts:105`) and `EventStore.append` (`EventStore.ts:36`) |
| `Flush` | `doFlushQueue` (`SyncEngine.ts:165-266`), insert at `:201`, queue delete at `:204-210` |
| `WriterPull` | `pullAndMerge` (`SyncEngine.ts:270-343`), overlapping calls coalesce through `pullInFlight` at `:272`, cursor advance at `:326-328` |
| `ForeignWrite` | another device inserting into the remote `events` table, seen by this device as a foreign row during a pull |
| `SaveSnapshot` | `saveSnapshot` (`SyncEngine.ts:350-436`), flush at `:365`, pull at `:382`, payload at `:385`, pending-write guard at `:390`, `asOfRemoteId` at `:396` |
| `Restore` | `doRestoreFromCloud` (`SyncEngine.ts:481-608`), validation at `:563-580`, wipe and append at `:583-592`, cursor at `:595`, delta pull at `:601` |
| `RestorePull` | the delta `pullAndMerge` at `SyncEngine.ts:601` |
| `FullPull` | the no-checkpoint fallback at `SyncEngine.ts:514` |

Bounds and assumptions:

- Two writer event tokens and one foreign event token.
  One writing device, one restoring device, and one insert from another device.
- The queue is ordered and each token is written once, matching `sync_queue` keyed by local id and a distinct payload per event.
- Overlapping pulls coalesce through `pullInFlight` (`SyncEngine.ts:272`), so the model treats a pull as one action.
- A flush either fully succeeds or leaves the queue untouched.
  Partial insert failure is out of scope.
- `SaveSnapshot` requires an empty queue, matching `saveSnapshot`'s early return on a flush error and the pending-write guard at `SyncEngine.ts:378`.
- The model checks states, not liveness, so it proves the absence of a duplicate or a loss, not that a write eventually reaches the server.

## What it does not cover

- Retry after a lost response.
  Migration `003_events_table.sql:7-18` has no unique constraint on `(user_id, client_id, device_local_id)`, and `doFlushQueue` re-sends the whole queue, so an insert that commits and then times out can be inserted twice on the server.
  This is a real adjacent risk, not verified by this model.
- Two devices restoring or pulling at the same time.
  A foreign insert is modelled, but the other device does not run its own snapshot or restore.
- Storage upload failure, checkpoint and blob mismatch fallback, and the newer-schema guard.
- The max-retries error state and its recovery.
- `flushOnPageHide` and `sendBeacon`, which do not delete queue rows at all and rely on the missing server-side deduplication key.

## Is my change covered

Rerun the check when a change touches any of these:

- `apps/app/src/sync/SyncEngine.ts`: `logEvent`, `doFlushQueue`, `pullAndMerge`, `saveSnapshot`, `doRestoreFromCloud`, `getLastPulledId`, `setLastPulledId`.
- `apps/app/src/events/EventStore.ts`: `append`, `bulkAppend`, `wipe`.
- `apps/app/supabase/migrations/` anything that changes the `events`, `sync_checkpoints`, or `sync-snapshots` contract.

A change to any other file does not need this check.

## Keep it true

The model is only as good as its conformance to the code.
The script enforces one conformance fact, that `saveSnapshot` calls `pullAndMerge` before it reads the payload.
Every other action is held in step by the coverage table and the sync commit.

Update procedure:

1. Run `tools/formal/sync-protocol/run.sh`.
2. If the conformance gate reports drift, re-read `saveSnapshot`, decide whether `PullBeforeSnapshot` is still `TRUE`, and update `current.cfg` and the action comment if the protocol changed.
3. If a model action no longer matches its code path, change the action and the coverage table together.
4. Run again and confirm the regression control still reproduces the duplicate-history violation.
   A control that passes means the model, not the code, is wrong.
5. Move the sync commit in [Current verdict](#current-verdict) forward only after confirming the model still describes the code at that commit.
