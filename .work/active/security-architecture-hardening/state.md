# State - security-architecture-hardening
_Plan: active/security-architecture-hardening/plan/PLAN.md · STATUS row: security-architecture-hardening · Status: active, S1+S2+P1 code complete · Updated: 2026-11-27_

## Current state & next

- S1 and S2 are code complete and committed separately (S1 f360628, S2 9b1200f).
- P1 is code complete and committed (d03d570): `EventStore.append` owns the atomic event plus queue write, and the provider watches the queue.
- S1 unit boxes pass; the direct-RPC unit box, the live box, and the perf box wait for the migration push.
- S2's skip box and perf box pass; rotation boxes wait for the operator.
- P1's four unit boxes pass; its two live boxes and its perf box stay open because they need the real stack.
- Next: operator pushes migration 035 and rotates the shared account; P2 (depends on P1) or the independent P3, P6, P8, and P9 can start.

## Done so far

- 2026-11-27 S1: migration `035_assessment_generation_material_binding.sql` replaces the four-argument enqueue with a three-argument function that reads the owner and material from the assessment and refuses a foreign material, keeps the 032 advisory lock, sends no material id, and drops the old overload.
- 2026-11-27 S1: the generation worker reads `assessment.material_id` instead of the queue payload and fails closed with `validation_failed` when `material.owner_id != assessment.user_id`.
- 2026-11-27 S1: `UserScopedClient.enqueue_generation` and both assessment routes use the three-argument call.
- 2026-11-27 S2: `e2e/roadmap-booking-live.spec.ts` no longer has the hardcoded email/password fallback; it skips with the same annotation as the other live specs.
- 2026-11-27 P1: `EventStore.append` writes the event row and its `sync_queue` row in one Dexie transaction, so a crash between them cannot strand an event.
- 2026-11-27 P1: `SyncEngine.logEvent` calls `append` only and no longer writes a second queue row.
- 2026-11-27 P1: `SyncProvider` watches `sync_queue` with `liveQuery` and schedules a flush for rows written outside `logEvent`.
- 2026-11-27 P1: `flushQueue` coalesces concurrent calls, so a scheduled flush and an explicit flush cannot push the same rows twice.

## Verification evidence

- S1 focused: `uv run pytest tests/test_generation_worker.py tests/test_assessments_api.py -q` -> 95 passed.
- New pins: a crafted payload naming another material still grounds on the assessment's material; an assessment pointing at a foreign-owned material fails closed with no provider call.
- Full service suite: 31 failed / 947 passed both before and after the change after restoring HEAD over the five touched files; the failing set is byte-identical, so the 31 failures are pre-existing test-order pollution, and the branch adds 2 passing tests.
- Ruff check and format check pass on every touched Python file (two pre-existing format-only hunks were reverted to keep the diff scoped).
- S2 skip: running the spec with `E2E_LIVE_EMAIL`/`E2E_LIVE_PASSWORD` unset skips with `E2E_LIVE_EMAIL / E2E_LIVE_PASSWORD not set`.
- Migration push dry-run failed before reaching the migration list: `DbConfigLoginRoleStatusError` with a `supabase_admin` password auth failure. The plan already reserves the live push for the operator.
- `ocr delegate` reviewed the four previewable files; tests were reviewed manually. Thermo-nuclear pass found no structural regression.
- P1 focused app tests: `pnpm --filter app test --pool=forks src/events/EventStore.test.ts src/sync/SyncEngine.test.ts src/sync/SyncProvider.test.tsx` -> 68 passed.
- P1 full app suite: `pnpm --filter app test --pool=forks` -> 107 files, 1289 passed (5 new tests over HEAD's 1284).
- P1 typecheck and lint: `pnpm typecheck` and `pnpm lint` -> clean.
- P1 red evidence: the new queue, rollback, concurrent-flush, and provider-watch tests failed before the change for the intended reasons; the rollback test failed because append resolved instead of rejecting.
- `ocr delegate rule` returned only the system rule group; manual review and the thermo-nuclear pass found no blocking issue in the three source files.

## Decisions in force

- S1 keeps the plan's selected shape: the assessment row is the only owner of material identity; the queue carries no material id.
- The enqueue RPC performs both owner checks in one read (caller owns assessment, assessment's material belongs to the caller), and the worker keeps the same check as defense in depth.
- `validation_failed` maps to telemetry outcome `partial` through the existing `outcome_for_error_code` contract, which `test_telemetry.py` already pins.
- S2 leaves the archived `capture-screenshots.mjs` literal alone; rotation makes it unusable and the plan scopes the code change to the e2e specs.
- P1 puts the atomic write in `append` rather than migrating every product caller to `logEvent`, per the plan's selected shape; direct appends are safe by construction.
- P1 keeps `bulkAppend` local-only so restores and dev seeds do not re-push history.
- P1 schedules from the queue watch only when no flush timer is pending, so a retry backoff is not shortened by another queue change.
- P1 coalesces an in-flight flush because the watch adds a second flush trigger; without it, two flushes can read the same rows and push duplicates.

## Open

- Migration 035 is not applied remotely and the old four-argument RPC still exists until it is; deploy the service change together with the push because the old service calls the dropped overload.
- Shared-account rotation has not happened. Until it does, the old credential is still usable and remains in an archived script (`.work/plans/archive/2026-07-03-third-review-report-work/capture-screenshots.mjs`).
- S1 live boxes (cross-tenant RPC rejection and enqueue p50) and S2 rotation boxes stay open.
- P1 live boxes stay open: they need a real generation against the live stack and a fresh-profile restore from the snapshot.
- P1 perf box stays open: the 100-write comparison needs a browser profile, because fake-indexeddb timing does not reflect the real IndexedDB path.
- `apps/app/src/assessments/attemptFlow.test.ts` also carries uncommitted event-projection-consolidation work; only the P1 schema hunk was staged in the P1 commit.
