# Scratchpad - quality-gate · session 2026-11-30

_state.md: active/quality-gate/state.md · Updated: 2026-11-30T09:00_

## Now / Next

- Doing: final commit of the dependency migration and the CI wiring.
- Next: push, run the first GitHub Actions push and nightly builds, observe the Sonar quality gate.
- Blocked: none locally. Sonar and the scheduled nightly can only be observed in CI.

## Session log

- 06:20 DONE   commit tier green, 11 passed in 60.9 s; hook installed at `.githooks`.
- 06:36 MEASURED full Stryker run, `packages/progress`: 65.17% in 2 min 11 s, 522 survived.
- 06:40 FOUND  audit: 1 critical + 29 high production advisories, mostly behind Astro 4.16.19.
- 06:45 MEASURED `e2e/smoke.spec.ts` passes against Vite + marketing alone, 10 tests in 6.5 s.
- 07:00 FOUND  service red count was inflated by 24 `429 rate limit exceeded` responses; the limiter bucket never reset between tests.
- 07:05 EDIT   `app/security.py` gained `reset_rate_limits`; `tests/conftest.py` clears it per test - 29 failed -> 5 failed, 973 passed.
- 07:30 DECIDED Python owns calibration; the TS `computeCalibration` is dead, `getPromptDetail` stays because the app uses it.
- 07:45 EDIT   moved calibration goldens to `progress-python`; the TS exporter now computes every case before replacing files.
- 08:00 FOUND  the gate exposed a real parity gap: TypeScript burn-up carried `startDate` and `deadline`, and the projection used the analytic/GP fallback; Python had neither.
- 08:10 EDIT   ported the projection and burn-up fields to Python; normalized day-of-week to UTC and removed the test TZ pin.
- 08:20 DONE   py-progress 102 passed, service 978 passed, push tier 15/15 in 83.1 s.
- 08:25 EDIT   Astro 7.4.13, `react-router-dom` 7.18.7, `ws` 8.23.1; production audit clean.
- 08:35 FOUND  Astro 7 needs Node 22.23.4+, and `astro check` needed the `@emnapi` peers linked under the symlinked node_modules.
- 08:40 DONE   marketing build and `astro check` clean; app 1,291 tests; smoke 10/10 on the new stack.
- 08:50 EDIT   smoke starts Vite via `E2E_APP_SERVER=vite`; mutation floor 64, low 70, high 80.
- 08:55 EDIT   added coverage steps for progress, roadmap, and the service; wired push, PR, schedule, and Sonar into `verify.yml`.
- 09:00 DONE   full nightly tier 23/23 in 155.5 s; mutation 64.96%; audit clean.
- 09:10 FOUND  first CI run failed on setup, not logic: `uv sync` skipped workspace packages, the smoke started `dev:app` which needs PDF assets, and the app suite ran twice.
- 09:15 EDIT   `uv sync --all-packages`, Vite-only smoke command, duplicate nightly runs removed, evidence upload added.
- 09:20 DONE   nightly tier 20/20 in 112.9 s after removing the duplicate suites.
