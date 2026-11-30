# Scratchpad - event-projection-consolidation · session 2026-11-27
_state.md: active/event-projection-consolidation/state.md · Updated: 2026-11-27T03:30_

## Now / Next

- Doing: closing the session; code and verification are complete.
- Next: user decides whether to commit and open a PR.
- Blocked: none.

## Session log

- 02:55 FOUND  session, booking, and slot folds duplicated across mapEvents, roadmapLifecycle, and roadmapProgress; direct consolidation would cycle through mapEvents -> roadmapLifecycle.
- 03:00 DECIDED extract a lifecycle-agnostic projection module so all readers share one fold.
- 03:05 EDIT   apps/app/src/progress/eventProjections.ts - new shared projections - verified.
- 03:08 EDIT   apps/app/src/progress/mapEvents.ts - moved folds out and re-exported - verified.
- 03:10 EDIT   apps/app/src/roadmap/roadmapLifecycle.ts - shared bookings and slot matching - verified.
- 03:12 EDIT   apps/app/src/roadmap/roadmapProgress.ts - shared sessions, marks, bookings, slots - verified.
- 03:14 EDIT   apps/app/src/assessments/attemptFlow.ts - reads through EventStore.table - verified.
- 03:15 EDIT   four page/hook db casts removed; AttemptTaker uses flow.listLocalAttempts - verified.
- 03:16 EDIT   deleted apps/app/src/sync/SyncEngine.ts_bkp - verified no references.
- 03:18 FOUND  first full-suite run had one unidentified failure; four later full runs passed 1284/1284.
- 03:20 FOUND  removing the lifecycle window filter broke a D-06 test; restored it as an optional match window. verified.
- 03:25 DONE   full app suite, workspace typecheck, lint, and build green.
- 03:28 DONE   graphify update completed; graphify-out dirty as expected.
