# State - security-architecture-hardening
_Plan: active/security-architecture-hardening/plan/PLAN.md · STATUS row: security-architecture-hardening · Status: active, S1+S2 code complete · Updated: 2026-11-27_

## Current state & next

- S1 and S2 are code complete and committed separately (S1 f360628, S2 9b1200f).
- S1 unit boxes pass; the direct-RPC unit box, the live box, and the perf box wait for the migration push.
- S2's skip box and perf box pass; rotation boxes wait for the operator.
- Next: operator pushes migration 035 and rotates the shared account, then P1 can start.

## Done so far

- 2026-11-27 S1: migration `035_assessment_generation_material_binding.sql` replaces the four-argument enqueue with a three-argument function that reads the owner and material from the assessment and refuses a foreign material, keeps the 032 advisory lock, sends no material id, and drops the old overload.
- 2026-11-27 S1: the generation worker reads `assessment.material_id` instead of the queue payload and fails closed with `validation_failed` when `material.owner_id != assessment.user_id`.
- 2026-11-27 S1: `UserScopedClient.enqueue_generation` and both assessment routes use the three-argument call.
- 2026-11-27 S2: `e2e/roadmap-booking-live.spec.ts` no longer has the hardcoded email/password fallback; it skips with the same annotation as the other live specs.

## Verification evidence

- S1 focused: `uv run pytest tests/test_generation_worker.py tests/test_assessments_api.py -q` -> 95 passed.
- New pins: a crafted payload naming another material still grounds on the assessment's material; an assessment pointing at a foreign-owned material fails closed with no provider call.
- Full service suite: 31 failed / 947 passed both before and after the change after restoring HEAD over the five touched files; the failing set is byte-identical, so the 31 failures are pre-existing test-order pollution, and the branch adds 2 passing tests.
- Ruff check and format check pass on every touched Python file (two pre-existing format-only hunks were reverted to keep the diff scoped).
- S2 skip: running the spec with `E2E_LIVE_EMAIL`/`E2E_LIVE_PASSWORD` unset skips with `E2E_LIVE_EMAIL / E2E_LIVE_PASSWORD not set`.
- Migration push dry-run failed before reaching the migration list: `DbConfigLoginRoleStatusError` with a `supabase_admin` password auth failure. The plan already reserves the live push for the operator.
- `ocr delegate` reviewed the four previewable files; tests were reviewed manually. Thermo-nuclear pass found no structural regression.

## Decisions in force

- S1 keeps the plan's selected shape: the assessment row is the only owner of material identity; the queue carries no material id.
- The enqueue RPC performs both owner checks in one read (caller owns assessment, assessment's material belongs to the caller), and the worker keeps the same check as defense in depth.
- `validation_failed` maps to telemetry outcome `partial` through the existing `outcome_for_error_code` contract, which `test_telemetry.py` already pins.
- S2 leaves the archived `capture-screenshots.mjs` literal alone; rotation makes it unusable and the plan scopes the code change to the e2e specs.

## Open

- Migration 035 is not applied remotely and the old four-argument RPC still exists until it is; deploy the service change together with the push because the old service calls the dropped overload.
- Shared-account rotation has not happened. Until it does, the old credential is still usable and remains in an archived script (`.work/plans/archive/2026-07-03-third-review-report-work/capture-screenshots.mjs`).
- S1 live boxes (cross-tenant RPC rejection and enqueue p50) and S2 rotation boxes stay open.
