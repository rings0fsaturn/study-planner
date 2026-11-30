# quality-gate

**Status:** implemented 2026-11-30, uncommitted.
**Goal:** agent-written code cannot reach a commit without passing format, lint, types, architecture, no-suppression, and unit checks.

## What runs

| Tier | Command | Contents |
|---|---|---|
| commit | `pnpm verify --tier=commit` | Prettier check, ESLint, `tsc`, `astro check`, ruff check and format check, strict mypy on `py-roadmap-engine`, dependency-cruiser, import-linter, no-suppression scan, app and engine unit suites |
| push | `pnpm verify --tier=push` | commit tier plus the Intelligence service suite and the production build |
| nightly | `pnpm verify --tier=nightly` | push tier plus coverage floors, Stryker on `packages/progress`, `pnpm audit`, and the e2e smoke |

The pre-commit hook in `.githooks/pre-commit` calls the commit tier. `git config core.hooksPath .githooks` activates it. CI (`.github/workflows/verify.yml`) calls the push tier and starts on `workflow_dispatch` until the parity decision below is resolved.

## Decisions

- ESLint uses `typescript-eslint` `strictTypeChecked` for the pure engines and `recommendedTypeChecked` for the app. The style-maximalist rules are out because Prettier owns formatting.
- Prettier rewrote the TS, TSX, CSS, JSON, and YAML tree once. Python is formatted by `ruff format`.
- Coverage floors come from measured runs. App: 69.75 lines, 84.01 branches, 77.43 functions. Progress: 93.95 lines, 90.3 branches, 95.77 functions. Roadmap engine: 86.92 lines, 80.17 branches, 91.42 functions.
- No suppressions are permitted. `scripts/no-suppressions.mjs` scans product and test code for `eslint-disable`, `@ts-ignore`, `noqa`, `type: ignore`, focused tests, disabled tests, and skip calls without a reason. E2E skips must carry an environment gate and a reason string.
- Architecture rules encode the documented boundaries: no cycles, engines cannot import apps or services, engines cannot import React or Dexie, the app cannot import Python or research, and auth cannot import the event store or sync.

## Known red

- `pnpm verify --tier=push` fails 5 tests in `services/intelligence`: 4 calibration golden mismatches and 1 `prompt-detail` golden whose `timeOfDay` still reflects the pre-UTC bug.
- It also fails 8 fixture cases in `packages/py-progress/tests` for the same calibration estimator mismatch.
- Product decision needed: TypeScript returns the Bayesian global multiplier, the Python service returns the enriched regression pace, and the committed goldens match neither. Pick the intended estimator, then regenerate goldens with `UPDATE_FIXTURES=1 pnpm test:fixtures` and align the other side.
- The service suite no longer exhausts its in-memory rate limiter: `services/intelligence/tests/conftest.py` clears the buckets per test. Full-suite failures dropped from 29 to 5.
- `timeOfDay` is now normalized to UTC in both engines, so the goldens generated on a non-UTC machine will need that field regenerated too.
- `pnpm test:fixtures` is compare-only and fails on 18 stale golden files. It runs in the nightly tier.

## Measured 2026-11-30

- Full Stryker run on `packages/progress`: 65.17% (1,026 killed, 20 timed out, 522 survived, 37 no coverage, 3 runtime errors) in 2 min 11 s at concurrency 4.
- Weakest files: `calibration.ts` 40%, `progress.ts` 45%, `cusum.ts` 51%, `materialLedger.ts` 52%, `trend.ts` 54%.
- `e2e/smoke.spec.ts` passes against Vite plus the marketing dev server alone: 10 tests in 6.5 s. It does not need Docker, the sidecar, or the Intelligence service.
- Production audit: 1 critical and 29 high advisories. The critical and most highs clear with Astro 7.2.8+; `react-router-dom` needs 7.18.2+, `ws` needs 8.21+.

## Not wired yet

- SonarCloud: `sonar-project.properties` is ready; the scan needs `SONAR_TOKEN` and the `sonar-scanner` binary.
- Python mutation testing: `mutmut` is not installed or configured. Stryker covers the TypeScript engine first.
- Strict mypy on `py-progress` (59 errors) and `services/intelligence/app` (138 errors). Disabling `disallow_any_generics` removed 223 annotation-only errors; the rest are real Optional-narrowing and return-type findings.
