# Plan - event projection consolidation

## Goal

Give roadmap lifecycle, roadmap progress, and engine-input mapping one home for
session, booking, and material event folds, without creating an import cycle.

## Problem

Three modules projected the same events independently:

- `apps/app/src/progress/mapEvents.ts` owned `mapSessions`, booking folding, and material readers.
- `apps/app/src/roadmap/roadmapLifecycle.ts` re-folded booking ids and session matching.
- `apps/app/src/roadmap/roadmapProgress.ts` re-mapped sessions, marks, and bookings.

Consolidating directly into `mapEvents` would cycle because `mapEvents` imports
`deriveRoadmapLifecycle`.

## Slices

1. Extract `apps/app/src/progress/eventProjections.ts` with `mapSessions`,
   `mapMaterialProgressMarks`, `roadmapMaterialPayloads`, `mapMaterialsForRoadmap`,
   `deriveBookingsForRoadmap`, `countCompletedBookings`, and `matchSessionsToSlots`.
2. Keep `mapEvents.ts` as the public reader facade and re-export the moved folds.
3. Rewire `roadmapLifecycle` and `roadmapProgress` to consume the projections.
4. Remove the `AttemptFlow` Dexie dependency: the flow reads through `EventStore.table`.
5. Delete the unreferenced `apps/app/src/sync/SyncEngine.ts_bkp`.

## Verification

- Focused suites for mapEvents, lifecycle, progress, attempt flow, and taker.
- Full app suite with `--pool=forks`.
- Workspace typecheck and lint.
- `pnpm build`.
