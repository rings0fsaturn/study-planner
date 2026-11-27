# Security and architecture hardening plan

_2026-11-27_

## What changes

The product stops accepting a caller-supplied material id for assessment generation.
The assessment row owns the material, and the generation worker verifies the owner.
The shared-account credential fallback is removed and the account is rotated.

The app gets one event write path, one event store interface, one transport module,
one attempt-flow provider, one event snapshot, and one roadmap projection module.
The Intelligence Service gets one retrieval module with two adapters and one JEV payload ceiling.
The parity fixtures compare the full shape, and each Python twin is either aligned or retired.
The e2e suite gets one support module and each spec runs once.

## Landing order and dependency graph

| PR | Change | Depends on | Branches from | Review gate |
|---|---|---|---|---|
| S1 | Bind generation to the owned material | none | trunk | live migration push |
| S2 | Remove the committed credential fallback | none | trunk | credential rotation |
| P1 | Event write seam | none | trunk | no |
| P2 | Event store interface and account switch | P1 | P1 | no |
| P3 | Retrieval consolidation | none | trunk | no |
| P4 | Attempt flow and transport consolidation | P1, P2 | P2 | interaction review |
| P5 | Event snapshot and roadmap projections | P1, P4 | P4 | interaction review |
| P6 | Parity fixture exporter | none | trunk | no |
| P7 | Python twin disposition | P6 | P6 | no |
| P8 | E2E support and project match | none | trunk | interaction review |
| P9 | Generation terminal policy | none | trunk | no |
| P10 | App cleanup batch | P1, P4, P5 | P5 | no |
| P11 | Service cleanup batch | P3, P9 | P9 | no |

Independent PRs can land in parallel when their files do not overlap.
S1 and S2 land first because they close live security holes.
P1 and P2 land before P4 and P5 because every later app unit reads and writes the event log.

## Verification rules

Each PR is done only when its unit, live, and perf boxes are checked.
A perf box that does not apply names the reason.
The live box drives the real stack with a concrete scenario and a pass predicate.
The failing test lands before the fix in the same PR.
The security PRs do not ride with refactors.

## S1. Bind assessment generation to the owned material

### Depends on

- [x] none

### Files

- `apps/app/supabase/migrations/035_assessment_generation_material_binding.sql`
- `services/intelligence/app/userrest.py`
- `services/intelligence/app/routers/assessments.py`
- `services/intelligence/app/generation/worker.py`
- `services/intelligence/tests/test_assessments_api.py`
- `services/intelligence/tests/test_generation_worker.py`

### Change

Replace the four-argument `enqueue_assessment_generation` with a three-argument function.
The function reads `user_id` and `material_id` from the owned assessment.
It keeps the advisory lock keyed by the material.
It sends `jobId`, `assessmentId`, and `correlationId` on the queue.
The worker reads `assessment.material_id`, loads that material, and fails closed unless
`material.owner_id == assessment.user_id`.
The old four-argument function is dropped.
`GenerationBlueprint.material_id` comes from the assessment row, not the queue payload.

Selected shape. The assessment is the only owner of material identity.
The caller supplies the assessment, the job id, and the correlation id.
The queue carries no material id, so it cannot disagree with the database.

Rejected shape. Keep the four-argument function and add a join check in the RPC.
That leaves two sources for the material and keeps an invalid state representable.

### Result

A caller cannot point their assessment at another user's material.
The normal generate and regenerate routes work unchanged.
The queue payload has one fewer field that can drift.

### Verification

- [ ] Unit. A direct RPC call as user A with an assessment owned by A and a material owned by B raises `P0002`, and `ingestion_jobs` gains no row.
- [x] Unit. A worker message whose material owner differs from the assessment owner fails closed with `validation_failed`.
- [x] Unit. The normal generate and regenerate tests pass with the three-argument client.
- [ ] Live. After the migration is pushed, repeat the cross-tenant RPC call with two synthetic accounts. Pass when it is rejected and the victim's material is never read.
- [ ] Performance. Measure the enqueue RPC p50 on a rollback transaction before and after. Pass within 10 percent. The change adds one column to an existing select.

## S2. Remove the committed credential fallback

### Depends on

- [x] none

### Files

- `e2e/roadmap-booking-live.spec.ts`
- `e2e/*.spec.ts` audit for other fallbacks

### Change

Delete the hardcoded email and password fallback.
Use the same `test.skip` gate as the other live specs when the env vars are missing.
Rotate the shared account outside the repository.
Record the rotation date in the task state.

### Result

The tracked source no longer contains a usable credential.
The spec skips honestly instead of signing in with a fallback.

### Verification

- [ ] Unit. No source file matches the shared-account email pattern.
- [x] Live. Run the spec with `E2E_LIVE_EMAIL` unset. Pass when it is skipped with the credential annotation, not failed.
- [ ] Live. Run the spec with the new credential in env. Pass when it signs in and completes.
- [ ] Live. Sign in with the old credential. Pass when it is rejected.
- [x] Performance. Not applicable. No runtime path changes.

## P1. Event write seam

### Depends on

- [x] none

### Files

- `apps/app/src/events/EventStore.ts`
- `apps/app/src/sync/SyncEngine.ts`
- `apps/app/src/sync/SyncProvider.tsx`
- `apps/app/src/events/EventStoreProvider.tsx`
- `apps/app/src/session/SessionLifecycle.ts`
- `apps/app/src/assessments/attemptFlow.ts`
- `apps/app/src/pages/assessments/AssessmentConfig.tsx`
- `apps/app/src/pages/assessments/AssessmentLibrary.tsx`
- `apps/app/src/pages/materials/PracticeThis.tsx`
- `apps/app/src/pages/practice/PracticeRun.tsx`
- `apps/app/src/library/useLibraryRows.ts`
- `apps/app/src/events/EventStore.test.ts`
- `apps/app/src/sync/SyncEngine.test.ts`

### Change

Make `EventStore.append` write the event and its `sync_queue` row in one Dexie transaction.
Make `SyncEngine.logEvent` call `append` and schedule the flush, without a second queue write.
Keep `bulkAppend` as the local-only path for restores and dev seeds.
Watch `sync_queue` from `SyncProvider` and schedule a flush when rows appear, so writes that do not go through `logEvent` still sync.

Selected shape. The queue is the write-ahead log, and `append` owns the atomic write.
Callers do not choose durability by import.
A direct `append` from the attempt flow or the assessment pages is safe by construction.

Rejected shape. Migrate every product caller to `useSync().logEvent` and delete `EventStore.append`.
That keeps the queue write outside the event transaction and leaves the crash window open.

### Result

Every product event reaches `sync_queue` and the remote `events` table.
The first successful flush schedules the first snapshot.
A crash between the event write and the queue write can no longer strand an event.

### Verification

- [x] Unit. `append` writes one `events` row and one `sync_queue` row.
- [x] Unit. A forced queue write failure rolls back the event row.
- [x] Unit. `logEvent` does not add a second queue row.
- [x] Unit. `bulkAppend` adds no queue rows.
- [ ] Live. Generate an assessment, then query the remote `events` table for `AssessmentCreated`. Pass when one row exists.
- [ ] Live. Clear IndexedDB in a fresh profile, sign in, and open the Assessment Library. Pass when the pointer is restored from the snapshot.
- [ ] Performance. Measure 100 sequential `SessionLogged` writes before and after. Pass within 20 percent, with one transaction per write.

## P2. Event store interface and account switch

### Depends on

- [ ] P1

### Files

- `apps/app/src/events/EventStore.ts`
- `apps/app/src/events/EventStoreProvider.tsx`
- `apps/app/src/assessments/attemptFlow.ts`
- `apps/app/src/library/useLibraryRows.ts`
- `apps/app/src/progress/useCalibration.ts`
- `apps/app/src/events/EventStoreProvider.test.tsx`
- `apps/app/src/assessments/attemptFlow.test.ts`

### Change

Replace the raw `table(name)` escape with named operations for attempts, the assessment cache,
sync state, the onboarding draft, the active session, the calibration cache, and the mastery cache.
Close the previous user's store when the active user changes.
Delete the temporary-DB open and close block that currently does not close the live store.
Seed tests through the named operations instead of casting to `db`.

### Result

Schema knowledge lives in one module.
Account switching releases the old database.
Tests exercise the store through its interface.

### Verification

- [ ] Unit. The old store's `close` is called on a user change.
- [ ] Unit. The new user's store opens empty.
- [ ] Unit. Attempt and cache reads and writes go through named operations.
- [ ] Live. Switch from account A to account B in one browser. Pass when B's library and roadmap render and A's data is not visible.
- [ ] Performance. Not applicable. No hot path changes.

## P3. Retrieval consolidation

### Depends on

- [ ] none

### Files

- `services/intelligence/app/routers/retrieval.py`
- `services/intelligence/app/generation/context.py`
- `services/intelligence/app/routers/guide.py`
- `services/intelligence/app/retrieval.py` new module
- `services/intelligence/tests/test_retrieval.py`
- `services/intelligence/tests/test_guide_api.py`

### Change

Create one retrieval module that owns query embedding, the match RPC, paging, scope, limits,
and typed error mapping.
Define a persistence adapter for the user-scoped path that uses the caller token and RLS.
Define a second adapter for the worker path that uses the service role.
The retrieval route, the guide route, and the generation context builder call the module.
The user route stops using service-role credentials and stops raising `HTTPException` with provider text.

### Result

One retrieval contract.
The user path is RLS-scoped by construction.
The 1000-row paging fix applies to every caller.
Errors carry a request id and the typed service shape.

### Verification

- [ ] Unit. The same query through both adapters returns the same chunks for the same owner.
- [ ] Unit. A cross-owner query returns not found.
- [ ] Unit. A provider failure maps to `provider_unavailable` with a request id.
- [ ] Live. Call `/v1/retrieval/search` as owner A for A's material. Pass with chunks.
- [ ] Live. Call it as owner B for A's material. Pass with not found.
- [ ] Performance. Measure the retrieval p50 on a fixed corpus before and after. Pass within 10 percent.

## P4. Attempt flow and transport consolidation

### Depends on

- [ ] P1
- [ ] P2

### Files

- `apps/app/src/assessments/attemptFlow.ts`
- `apps/app/src/library/useLibraryRows.ts`
- `apps/app/src/pages/assessments/AssessmentDetail.tsx`
- `apps/app/src/pages/assessments/AttemptTaker.tsx`
- `apps/app/src/pages/practice/PracticeRun.tsx`
- `apps/app/src/assessments/AttemptFlowProvider.tsx` new
- `apps/app/src/assessments/useAssessmentEnvelopes.ts` new
- `apps/app/src/lib/serviceTransport.ts` new
- `apps/app/src/assessments/assessmentClient.ts`
- `apps/app/src/guide/guideClient.ts`
- `apps/app/src/lib/intelligenceClient.ts`
- `apps/app/src/materials/materialClient.ts`

### Change

Create one per-user attempt-flow provider that owns `createAttemptFlow` and the mastery refresh.
Create one envelope hydrator and poller for a set of assessment ids.
Create one transport module that owns request id minting, timeout, retry, backoff, abort
classification, error body parsing, and typed error construction.
Reduce the domain clients to endpoint and error-code adapters.
Delete the fabricated fallback grade and the `_unused` parameter in `pollGrade` and `recordGrade`.

### Result

The library, assessment detail, and practice run share one flow and one poller.
Every grade observation refreshes mastery once.
Every client gets rule 22 behaviour from one place.

### Verification

- [ ] Unit. A queued attempt drains once after reconnect.
- [ ] Unit. A grade observed on any page triggers one mastery refresh.
- [ ] Unit. The transport retries one 5xx, times out one abort, and normalizes one `TypeError` per domain.
- [ ] Live. Take one practice problem offline, reconnect, and wait for the grade. Pass with one `QuestionGraded` event and one graded problem.
- [ ] Live. Open the Assessment Library with a generating assessment. Pass with one poll per interval and no `GET /attempts` storm.
- [ ] Performance. Measure the library reload with 9 cached assessments before and after. Pass with no increase in request count.

## P5. Event snapshot and roadmap projections

### Depends on

- [ ] P1
- [ ] P4

### Files

- `apps/app/src/events/EventLogProvider.tsx` new
- `apps/app/src/events/useEventLog.ts` new
- `apps/app/src/roadmap/projections.ts` new
- `apps/app/src/roadmap/roadmapLifecycle.ts`
- `apps/app/src/roadmap/roadmapProgress.ts`
- `apps/app/src/progress/eventProjections.ts`
- `apps/app/src/progress/mapEvents.ts`
- `apps/app/src/roadmap/RoadmapCalendar.tsx`
- `apps/app/src/pages/Home.tsx`
- `apps/app/src/pages/Roadmaps.tsx`
- `apps/app/src/pages/Week.tsx`
- `apps/app/src/library/useLibraryRows.ts`

### Change

Create one event-log snapshot provider that reads the log once and exposes the events plus the
common derived projections.
Create one roadmap projection module that owns identity, materials, the material ledger,
bookings, capacity, and completion.
Make the lifecycle entry the source for completion and make the progress summary read it.
Remove the duplicate lifecycle derivation on the calendar and roadmaps pages.
Delete the dead `capacityWeeklyTarget` and the unused `deriveSlotStatuses` export if the cleanup PR has not already removed them.

### Result

Pages stop calling `getAll`.
One append invalidates one snapshot.
Lifecycle completion and the progress summary agree.

### Verification

- [ ] Unit. The snapshot reads the log once per append.
- [ ] Unit. The lifecycle entry and the progress summary agree on the same fixture.
- [ ] Unit. The roadmap projection returns the same ledger as the current code for a legacy slot roadmap and a no-slot roadmap.
- [ ] Live. Load Home, Week, Roadmap, and Assessment Library with a seeded account. Pass with zero `getAll` calls from pages after the snapshot mounts and the same rendered numbers.
- [ ] Performance. Measure the `getAll` count and the Home render time before and after. Pass with zero page-level `getAll` calls and no render regression.

## P6. Parity fixture exporter

### Depends on

- [ ] none

### Files

- `scripts/fixture-export/helpers.ts`
- `scripts/fixture-export/export-all.ts`
- `scripts/fixture-export/export.test.ts`
- `scripts/export-vitest-fixtures.mjs`
- `package.json`
- `tests/fixtures/pillar-a/progress/*`
- `packages/py-progress/tests/test_fixtures.py`

### Change

Derive each fixture input from the same values passed to the run.
Remove `Math.random()` from session ids.
Compare the full shape in both directions, so a missing or extra key fails.
Delete duplicate cases.
Wire the exporter into named package scripts for export and verification.
Add cases for `materialConsumedMinutes`, `nextContext`, and a no-slot roadmap with capacity fields.

### Result

A fixture cannot pass while the Python output omits a field the TypeScript output emits.
The fixture tree shrinks.
The exporter is runnable from the repository root.

### Verification

- [ ] Unit. A new case with `materialConsumedMinutes` and `nextContext` fails on the current subset comparison and passes after the full-shape comparison.
- [ ] Unit. Running the exporter twice produces byte-identical files.
- [ ] Unit. No fixture input contains a random id.
- [ ] Live. Run the Python fixture suite against the new tree. Pass with the same coverage and no duplicate cases.
- [ ] Performance. Measure the fixture suite runtime before and after. Pass within 20 percent or lower.

## P7. Python twin disposition

### Depends on

- [ ] P6

### Files

- `packages/py-progress/src/py_progress/calibration.py`
- `packages/py-progress/src/py_progress/progress.py`
- `packages/py-progress/src/py_progress/types.py`
- `packages/py-progress/src/py_progress/bayesian.py`
- `packages/py-progress/src/py_progress/cusum.py`
- `packages/py-progress/src/py_progress/trend.py`
- `services/intelligence/app/schemas/progress.py`
- `services/intelligence/app/routers/progress.py`
- `services/intelligence/app/routers/roadmap.py`
- `packages/py-roadmap-engine/*`
- `packages/py-progress/tests/conftest.py`
- `services/intelligence/Dockerfile`

### Change

Recommendation. Keep `py-progress` for calibration and mastery. Delete the unused progress path and the roadmap twin.

`py-progress` calibration stays because the app calls `/v1/calibration`.
Align its denominator to `materialConsumedMinutes ?? plannedMinutes`.
Add the missing `nextContext` and time zone cases.
Make the service time zone explicit.

`py-progress` progress has no app caller.
Delete the `/v1/progress` route and the `compute_progress` path that no production caller uses.

`py-roadmap-engine` has no app caller and implements only the deprecated slot path.
Delete it and the `/v1/roadmap` routes.

Before deletion, confirm no research or external consumer uses either route or package.
Record the evidence in the task state.
Do not keep a twin that no production path calls.

### Result

Each Python engine either matches the TypeScript contract or leaves the repository.
The parity suite covers the fields that used to diverge.
Production and fixtures run in the same time zone.

### Verification

- [ ] Unit. A calibration case with `materialConsumedMinutes` and `nextContext` passes in both stacks.
- [ ] Unit. A no-slot roadmap with capacity fields produces the same planned curve in both stacks, if the Python progress path stays.
- [ ] Unit. No fixture reads a time zone other than the service time zone.
- [ ] Live. Call `/v1/calibration` and the TypeScript engine on the same fixture. Pass with the same multiplier and projection basis.
- [ ] Live. If a route is removed, call it and pass when it returns the documented removal response.
- [ ] Performance. Measure the calibration p50 before and after. Pass within 10 percent.

## P8. E2E support and project match

### Depends on

- [ ] none

### Files

- `e2e/support.ts` new
- `e2e/fixtures.ts`
- `e2e/playwright.config.ts`
- `e2e/*.spec.ts`

### Change

Create one support module for sign-in, authenticated fetch, material seeding, assessment seeding,
ready waits, cleanup, request-id capture, and redaction checks.
Expose it through the shared fixture.
Give each Playwright project an explicit `testMatch`.
Make live specs use the project `baseURL`.
Replace the 25 `signIn` copies and the 5 `cleanupRunAssessments` copies.

### Result

Each spec runs once.
Shared-account hygiene lives in one place.
A locator or wait fix applies to every spec.

### Verification

- [ ] Unit. `playwright test --list` shows each live spec once.
- [ ] Live. Run one app live spec and one marketing spec under their projects. Pass with one instance each.
- [ ] Live. Run the assessment delete live spec with a seeded leftover. Pass with a clean account.
- [ ] Performance. Measure the collected test count before and after. Pass when the live count halves.

## P9. Generation terminal policy

### Depends on

- [ ] none

### Files

- `services/intelligence/app/generation/worker.py`
- `services/intelligence/app/ingestion/arm.py`
- `services/intelligence/app/grading/worker.py`
- `services/intelligence/app/deletion/worker.py`
- `services/intelligence/tests/test_generation_worker.py`

### Change

Extract the terminal decision from `GenerationWorker._process` into a policy unit that maps
loop state to one terminal action.
Name the generation retryable-archive rule as an explicit mode in the shared arm contract, or
migrate generation to the shared contract and delete the second rule.
Keep the existing outcomes. This PR changes structure, not product behavior.

### Result

The terminal table is testable without a fake repo for the whole method.
The arm contract has one definition.
A new arm adds a row, not a branch.

### Verification

- [ ] Unit. The policy table covers every current terminal outcome.
- [ ] Unit. The existing generation worker scenarios produce the same job and assessment states.
- [ ] Live. Run one objective, one written, and one coding generation. Pass with the same statuses and warnings as before.
- [ ] Performance. Not applicable. No hot path changes.

## P10. App cleanup batch

### Depends on

- [ ] P1
- [ ] P4
- [ ] P5

### Files

- `apps/app/src/components/BurnUpChart.tsx`
- `apps/app/src/roadmap/feedback/useLoopDecision.ts`
- `apps/app/src/auth/AuthGate.ts`
- `apps/app/src/assessments/AssessmentProvider.tsx`
- `apps/app/src/guide/GuideProvider.tsx`
- `apps/app/src/lib/intelligenceClient.ts`
- `apps/app/src/materials/useMaterialLibrary.ts`
- `apps/app/src/materials/types.ts`
- `apps/app/src/session/types.ts`
- `apps/app/src/events/ProgressEngine.ts`
- `apps/app/src/events/index.ts`
- `packages/roadmap-engine/src/debug-test.ts`

### Change

Extract the BurnUp chart model and keep the renderer thin.
Make the loop verdict cache user-scoped or delete it.
Move token provisioning behind the auth gate.
Route material realtime through the injected client.
Give Material one kind vocabulary and one badge map.
Delete the deprecated ProgressEngine and its dead functions.
Delete the console debug script in the package source.

Each item is a separate commit inside the PR.

### Result

The chart tests assert the model users see.
No cache outlives its user.
One token path and one material badge table.
Dead code leaves the tree.

### Verification

- [ ] Unit. The chart model covers the current chart scenarios.
- [ ] Unit. A second account does not read the first account's loop verdict.
- [ ] Unit. Material badge labels agree across the onboarding, session, booking, and library renderers.
- [ ] Live. Open Home, a session, the booking sheet, and the library. Pass with the same badges.
- [ ] Performance. Measure the Home render time before and after. Pass with no regression.

## P11. Service cleanup batch

### Depends on

- [ ] P3
- [ ] P9

### Files

- `services/intelligence/app/routers/serialization.py`
- `services/intelligence/app/routers/feedback.py`
- `services/intelligence/app/routers/loop.py`
- `services/intelligence/app/routers/retrieval.py`
- `services/intelligence/app/dependencies.py`
- `services/intelligence/app/userrest.py`
- `services/intelligence/app/jev/__init__.py`
- `services/intelligence/app/schemas/progress.py`
- `services/intelligence/app/schemas/roadmap.py`
- `packages/py-progress/openapi.yaml`

### Change

Move the shared JEV body validation and provider error mapping into one module.
Give the HTTP clients one lifecycle policy, with a request-scoped client that closes.
Remove the unused JEV package re-exports and the stale function-local imports.
Make the API return one error shape, or document each shape at the route.
Delete the stale OpenAPI file or wire it into a contract test.
Remove the duplicate `dump_model`.

Each item is a separate commit inside the PR.

### Result

One untrusted-body validator, one error shape, one client lifecycle.
The API documentation matches the code.

### Verification

- [ ] Unit. The JEV ceiling tests cover both routes from one suite.
- [ ] Unit. A request-scoped client closes after the response.
- [ ] Unit. Every route error carries `code`, `message`, `requestId`, and `retryable`.
- [ ] Live. Call one route per error class and pass with the same shape and a request id in the log.
- [ ] Performance. Measure the authenticated route p50 before and after. Pass within 10 percent.

## What stays unproven until execution

The cross-tenant exploit is confirmed by source reading, not by a live call.
The live migration push and the credential rotation need operator action.
The cross-device restore for each event kind is confirmed by a live browser check, not by a unit test.
The perf baselines are named but not measured.
The Python twin decision for progress and roadmap is evidence-gated, not final.
