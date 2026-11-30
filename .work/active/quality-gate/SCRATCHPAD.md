# Scratchpad - quality-gate · session 2026-11-30

_state.md: active/quality-gate/state.md · Updated: 2026-11-30T07:10_

## Now / Next

- Doing: grilling round 1 on the four skipped nightly checks (smoke, audit, Sonar, mutation).
- Next: user answers Q1-Q6, then prototype the Astro upgrade and set the mutation floor.
- Blocked: calibration estimator decision (Q2) blocks a green push tier and therefore nightly.

## Session log

- 06:20 DONE   commit tier green, 11 passed in 60.9 s; hook installed at `.githooks`.
- 06:36 MEASURED full Stryker run, `packages/progress`: 65.17% in 2 min 11 s, 522 survived.
- 06:40 FOUND  audit: 1 critical + 29 high prod advisories; almost all behind Astro 4.16.19.
- 06:45 MEASURED `e2e/smoke.spec.ts` passes against Vite + marketing alone, 10 tests in 6.5 s; the shared config demands `dev:full` unnecessarily.
- 07:00 FOUND  service suite red count was inflated by 24 `429 rate limit exceeded` responses; the limiter bucket never reset between tests.
- 07:05 EDIT   `app/security.py` gained `reset_rate_limits`; `tests/conftest.py` clears it per test - verified, 29 failed -> 5 failed, 973 passed.
- 07:08 FOUND  the remaining 5 are 4 calibration goldens plus 1 prompt-detail golden whose `timeOfDay` still encodes the pre-UTC bug.
- 07:10 DECIDED ask the nightly design questions before wiring anything; record the measured numbers in `state.md`.
