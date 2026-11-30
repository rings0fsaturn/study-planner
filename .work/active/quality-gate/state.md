# quality-gate

**Status:** implemented 2026-11-30; push and nightly green locally; the first CI run exposed two setup gaps that are now fixed and re-running.
**Goal:** agent-written code cannot reach a commit or a nightly run without passing format, lint, types, architecture, no-suppression, unit, coverage, mutation, audit, and smoke checks.

## What runs

| Tier | Command | Contents |
|---|---|---|
| commit | `pnpm verify --tier=commit` | Prettier check, ESLint, `tsc`, `astro check`, ruff check and format check, strict mypy on `py-roadmap-engine`, dependency-cruiser, import-linter, no-suppression scan, app and engine unit suites |
| push | `pnpm verify --tier=push` | commit tier plus the Python progress and roadmap suites, the Intelligence service suite, and the production build |
| nightly | `pnpm verify --tier=nightly` | push tier plus golden parity, coverage for app, progress, roadmap, and the service, Stryker, `pnpm audit`, and the browser smoke |

The pre-commit hook in `.githooks/pre-commit` calls the commit tier. `git config core.hooksPath .githooks` activates it.
`.github/workflows/verify.yml` runs the push tier on main, pull requests, and manual dispatch, and the nightly tier on the 03:00 UTC schedule.
The nightly job writes the app env from repository secrets, then runs the SonarQube Cloud scan with `SONAR_TOKEN` and `sonar.qualitygate.wait=true`.

## Decisions

- Python owns calibration. Its goldens live in `tests/fixtures/pillar-a/progress-python` and are written by `UPDATE_FIXTURES=1 uv run pytest packages/py-progress/tests/test_fixtures.py`. The dead TypeScript `computeCalibration` is deleted; `getPromptDetail` stays because the app uses it locally.
- The fixture exporter computes every case before replacing files, so one failing case cannot erase the goldens.
- Astro 7.4.13, `react-router-dom` 7.18.7, and a `ws` 8.23.1 override. The production audit is clean at high.
- Astro 7 requires Node 22.23.4 or newer. Local is 22.23.5 and CI pins 22.23.5.
- The smoke starts Vite and marketing only, so it runs without Docker. The live service specs still use `pnpm dev:full`.
- Mutation floor 64, low 70, high 80, measured 64.96 after deleting the dead TypeScript calibration.
- Coverage floors come from measured runs. App: 69.75 lines, 84.01 branches, 77.43 functions. Progress: 93.95 lines, 90.3 branches, 95.77 functions. Roadmap engine: 86.92 lines, 80.17 branches, 91.42 functions.
- No suppressions are permitted. `scripts/no-suppressions.mjs` scans product and test code for `eslint-disable`, `@ts-ignore`, `noqa`, `type: ignore`, focused tests, disabled tests, and skip calls without a reason. E2E skips must carry an environment gate and a reason string.
- Architecture rules encode the documented boundaries: no cycles, engines cannot import apps or services, engines cannot import React or Dexie, the app cannot import Python or research, and auth cannot import the event store or sync.

## Measured 2026-11-30

- commit tier: 11 passed in 63.6 s.
- push tier: 15 passed in 83.1 s.
- nightly tier: 20 passed in 112.9 s.
- Stryker on `packages/progress`: 64.96% (1,018 killed, 20 timed out, 524 survived, 36 no coverage).
- Production audit: no known vulnerabilities.
- Smoke: 10 tests in 11.6 s against Vite and marketing.
- Suites: app 1,291, progress 107, py-progress 102, py-roadmap 30, service 978.

## Known red

- None locally. The first Sonar scan and its quality gate result are not yet observed because they run in CI.

## Not wired yet

- Python mutation testing: `mutmut` is not installed or configured. Stryker covers the TypeScript engine.
- Strict mypy on `py-progress` (59 errors) and `services/intelligence/app` (138 errors).
