# State - event-projection-consolidation
_Spec/Plan: active/event-projection-consolidation/plan/PLAN.md · STATUS row: event-projection-consolidation · Status: active, uncommitted · Updated: 2026-11-27_

## Current state & next

- Code complete and verified 2026-11-27, uncommitted.
- Full app suite 1284/1284 (four consecutive clean runs after one unreproduced flake), workspace typecheck and lint clean, build green.
- Next: user decision on committing and opening a PR.

## Done so far

- 2026-11-27: added `apps/app/src/progress/eventProjections.ts` as the low-level fold module.
- 2026-11-27: `mapEvents.ts` now imports and re-exports the folds, keeping the established reader path.
- 2026-11-27: `roadmapLifecycle.ts` and `roadmapProgress.ts` consume the shared projections; duplicate session, booking, and slot folds deleted.
- 2026-11-27: `AttemptFlowDeps` no longer takes a Dexie handle; it reads through `EventStore.table`; four `eventStore.db` casts removed from pages/hooks.
- 2026-11-27: deleted `apps/app/src/sync/SyncEngine.ts_bkp` (424 lines, no references).
- 2026-11-27: added a booking edit/clear pin to `roadmapProgress.test.ts`.
- Net source diff: about 834 deletions, 152 insertions before the plan/journal files.

## Flow trace

1. `eventProjections.ts:20` maps sessions; `:181` folds bookings; `:193` counts completed bookings; `:208` matches sessions to legacy slots.
2. `mapEvents.ts:19` imports those folds and `:21` re-exports them; `findRoadmap`/`findActiveRoadmap` stay the high-level resolvers.
3. `roadmapLifecycle.ts:131` uses `deriveBookingsForRoadmap` for no-slot plans, `:138` uses `matchSessionsToSlots` with the roadmap window (D-06), and `:142` counts completed bookings.
4. `roadmapProgress.ts:51` uses the shared booking fold, `:82` the shared slot matcher, and `:52` reuses the already-mapped session list.
5. `attemptFlow.ts:200` reads attempt rows through `EventStore.table`; pages only pass `eventStore` and the injected transport.

## Files affected

- `apps/app/src/progress/eventProjections.ts` - new shared projection module.
- `apps/app/src/progress/mapEvents.ts` - moved folds out, keeps reader facade.
- `apps/app/src/roadmap/roadmapLifecycle.ts` - shared booking and slot projections.
- `apps/app/src/roadmap/roadmapProgress.ts` - shared session, mark, booking, slot projections.
- `apps/app/src/assessments/attemptFlow.ts` - Dexie dependency removed.
- `apps/app/src/pages/assessments/AssessmentDetail.tsx` - dropped db cast.
- `apps/app/src/pages/assessments/AttemptTaker.tsx` - dropped db cast and local table query; reads via flow.
- `apps/app/src/pages/practice/PracticeRun.tsx` - dropped db cast.
- `apps/app/src/library/useLibraryRows.ts` - dropped `dbOf` duck-typing guard.
- `apps/app/src/assessments/attemptFlow.test.ts` - harness now passes only the event store.
- `apps/app/src/roadmap/roadmapProgress.test.ts` - booking edit/clear pin.
- `apps/app/src/sync/SyncEngine.ts_bkp` - deleted dead backup.

## Pitfalls & rules

- Do not import `mapEvents` from `eventProjections`; that recreates the lifecycle cycle the extraction removes.
- Keep `mapEvents` as the reader import path per rule 41; new low-level folds belong in `eventProjections`.
- `matchSessionsToSlots` must keep the optional roadmap window because D-06 excludes out-of-window sessions from lifecycle slot counts.
- `mapSessions` keeps the numeric duration guard; a non-number duration must become 0, never concatenate into logged minutes.
- `AttemptFlow` owns Dexie access; pages pass the event store, not a raw database handle (rule 30).

## Decisions in force

- Decided a separate low-level projection module over folding into `mapEvents` because `mapEvents` already imports lifecycle and the reverse edge would cycle (2026-11-27).
- Decided `RoadmapProjectionScope` carries only `payload` + `roadmapCreatedAt` so projections do not depend on the lifecycle entry type (2026-11-27).
- Decided `AttemptFlow` reads tables through `EventStore.table` because the store already exposes that seam and four page casts were reaching past it (2026-11-27).
- Decided to keep the deletes and the refactor in one change because the removed backup file and the seam cleanup are independent, low-risk, and verified together (2026-11-27).

## Open

- One full-suite run failed once with an unidentified test and did not reproduce in four later full runs; treat as a flake unless it recurs with a name.
- Commit and PR decision is with the user; nothing staged.
