# Study Tracker Web

## Purpose

This repository contains a mobile-first study planning product and its supporting research workspace.
The product combines an Astro marketing site, a React application mounted at `/study`, and a Python Intelligence Service.

## Start Here

Before planning, editing, reviewing, or running project workflows:

1. Read [`.work/STATUS.md`](.work/STATUS.md) for the current project state and active work.
2. Read [`.agents/rules/README.agents.md`](.agents/rules/README.agents.md), then read every rule selected by its index for the task.
   Rules directly in `.agents/rules/` are already in context.
   Rules under `.agents/rules/reference/` are not: read the matching files by path.
3. Read the relevant contract under [`.work/specs/`](.work/specs/) and the active task's `state.md` and `SCRATCHPAD.md` under [`.work/active/<task-id>/`](.work/active/).
4. Inspect the live implementation and tests before relying on architecture summaries or prior-session notes.
5. Check `git status --short`; parallel sessions share this checkout, so preserve unrelated changes and stage only the files this task changed.

The live checkout is the source of truth.
If a rule or planning document conflicts with the code, verify the behavior and record the discrepancy instead of guessing.

## Project Agent Resources

Rules and skills for work in this checkout:

- Rules: [`.agents/rules/`](.agents/rules/)
  The files there are injected into every session; `reference/` is not, and those must be opened by path.
- Project Local Skills: [`.agents/skills/`](.agents/skills/), [`.opencode/skills/`](.opencode/skills/)
- Global Skills: [`~/.agents/skills/`](~/.agents/skills/)

<agent_configuration>

  <mandatory_skills>
    <skill purpose="ui_ux_decisions">impeccable</skill>
    <skill purpose="code_review">
      <tool>open-code-review-delegate</tool>
      <tool>thermo-nuclear-code-quality-review</tool>
    </skill>
    <skill purpose="code_writing_principles">
      <tool>tdd</tool>
      <tool>ponytail</tool>
    </skill>
    <skill purpose="task_tracking">work-journal-orchestrator</skill>
  </mandatory_skills>

  <development_loop>

    <phase order="1" name="gather_context">
      <action>Always gather context first before taking any action.</action>
    </phase>

    <phase order="2" name="create_plan">
      <action>Create a plan based on the gathered context.</action>
    </phase>

    <phase order="3" name="implement">
      <action>Follow test-first development.</action>
      <action>For a test-only phase, prove each added pin by temporarily mutating the guarded behavior and confirming the test fails; restore and re-run to green.</action>
      <action>Apply coding practices.</action>
      <uses_skills>
        <skill>tdd</skill>
        <skill>ponytail</skill>
      </uses_skills>
    </phase>

    <phase order="4" name="code_review" recurring="after_each_phase">
      <action>Run code review checks.</action>
      <action>Scope the review to the phase's changed files; OCR preview includes unrelated dirty files and excludes test files by default. For a test-only phase, resolve rule groups with `ocr delegate rule` on those paths and review the manual diff.</action>
      <action>Put the returned fix list in the todo tool before editing.</action>
      <uses_skills>
        <skill>open-code-review-delegate</skill>
        <skill>thermo-nuclear-code-quality-review</skill>
      </uses_skills>
    </phase>

    <phase order="5" name="ui_check" condition="if development involves UI">
      <action>Always load UI/UX skill before proceeding.</action>
      <uses_skills>
        <skill>impeccable</skill>
      </uses_skills>
    </phase>

    <phase order="6" name="update_scratchpad" recurring="after_every_phase">
      <action>Update SCRATCHPAD with current progress and state.</action>
    </phase>

    <phase order="7" name="close_session" condition="after all planned phases complete">
      <action>Close out the session.</action>
      <uses_skills>
        <skill>work-journal-orchestrator</skill>
      </uses_skills>
    </phase>

  </development_loop>

</agent_configuration>


When a <skill> is named or triggered, read `<skill>/SKILL.md` and follow that.
Do not use `.codex/`, `.claude/`, plugin-cache, user-home, or sibling-checkout copies unless the user explicitly requests an external fallback.
Use `$add-project-rule` for any addition, update, rename, split, or reorganization under `.agents/rules/`.

## Agent Turn Recovery

A turn can degenerate into a repetition loop and emit no tool call; work already committed is unaffected.
To recover: check `git status --short` and the active [`SCRATCHPAD.md`](.work/active/), then resume from the next concrete edit; the last phase commit is the floor.
To prevent: follow the phase-4 review-fix todo discipline, make the first tool call early instead of narrating the whole batch, and keep subagent review output terse (`file:line - issue - fix`).
A review subagent that returns no findings list is degenerate: re-run it fresh, never resume the degenerate session.

## Repository Map

| Path | Responsibility |
|---|---|
| `apps/marketing/` | Astro marketing site served at the apex domain. |
| `apps/app/` | Vite and React application mounted under `/study`. |
| `services/intelligence/` | FastAPI service for calibration, projection, and roadmap intelligence. |
| `packages/design-tokens/` | Shared Marginalia design tokens and component primitives. |
| `packages/progress/` | TypeScript progress and projection logic. |
| `packages/roadmap-engine/` | TypeScript roadmap and booking engine. |
| `packages/py-progress/` | Python progress-engine counterpart. |
| `packages/py-roadmap-engine/` | Python roadmap-engine counterpart. |
| `e2e/` | Playwright configuration, browser tests, and visual evidence. |
| `research/` | Research code, datasets, results, and durable research documentation. |
| `college/mydeliverables/` | Dissertation reports, papers, decks, and submission artifacts. |
| `.work/` | Tracked project state, specs, plans, verification logs, prompts, and handovers. |

For deeper structure, use [`design/architecture.md`](design/architecture.md), [`design/algo/ROADMAP_ENGINE_GUIDE.md`](design/algo/ROADMAP_ENGINE_GUIDE.md), and the live package entrypoints.

## Working Contracts

The main product contract is [`.work/specs/prd/PRD-study-tracker-web.md`](.work/specs/prd/PRD-study-tracker-web.md).
Vertical-slice issue contracts live under [`.work/specs/issues/`](.work/specs/issues/).
Active task records (`state.md` + session `SCRATCHPAD.md` + `plan/`) live under [`.work/active/<task-id>/`](.work/active/); the `.work/` layout follows the `work-journal-orchestrator` contract (see [`.work/README.md`](.work/README.md)).
The Marginalia visual reference is [`design/marginalia.html`](design/marginalia.html).
Application test credentials are stored in `.work/specs/test-login-cred.txt` and must not be copied into source, tests, logs, or responses.

## Environment Files

These are the repository's environment files. `.env.example` files are tracked templates; copy them to the matching secret-bearing file (listed as gitignored) and fill in values. Never print values, commit these files, or copy secrets into source, tests, or logs.

| Path | Git status | Purpose |
|---|---|---|
| `.env.git.local` (root) | gitignored | Operator tokens for tooling: GitHub CLI PAT (`TOKEN`) and Hugging Face token (`HF_TOKEN`). |
| `apps/app/.env.local` | gitignored | Live local-dev values for the React app: Supabase URL and keys. |
| `services/intelligence/.env` | gitignored | Live secrets for the Intelligence Service and ingestion worker: Supabase access token, Gemini and OpenRouter API keys. |
| `apps/app/.env.example` | tracked | Copy-to-`.env.local` template for the React app. |
| `services/intelligence/.env.example` | tracked | Copy-to-`.env` template for the Intelligence Service. |
| `docker/.env.example` | tracked | Copy-to-root-`.env` template for the Docker Compose stack. |
| `.env` (root) | gitignored | Runtime env for the Docker Compose stack, created from `docker/.env.example`. Not currently present. |
| `research/external/open-notebook/.env.example` | untracked | Config template for a vendored research tool; unrelated to the product. |

## Common Commands

```bash
# Managed local development runtime (Vite/Astro/uvicorn processes)
./full-app status full
./full-app start full
./full-app stop full

# Containerized product runtime (Docker Compose stack)
./docker-app start
./docker-app status
./docker-app logs
./docker-app restart
./docker-app stop

# Frontend development
pnpm dev
pnpm dev:marketing
pnpm dev:app
pnpm dev:intelligence

# Verification
pnpm verify --tier=commit            # what the pre-commit hook runs
pnpm verify --tier=push              # adds the Intelligence service suite
pnpm verify --tier=nightly           # coverage, mutation, golden parity, audits, e2e smoke
pnpm lint                            # eslint . --max-warnings=0
pnpm typecheck
pnpm format                          # prettier --write .
pnpm --filter app test --pool=forks  # app unit suite, no coverage
pnpm test:e2e
pnpm build
uv run ruff check <paths>
uv run ruff format --check <paths>
uv run mypy packages/py-roadmap-engine/src
```

Use the applicable runtime, Playwright, registry, Docker, and document rules before running sensitive workflows.
Run the smallest relevant check first, then broaden verification in proportion to the change.
A pre-commit hook runs `pnpm verify --tier=commit` on every commit: formatting, lint, types, architecture conformance, the no-suppression check, and the unit suites.
Run `pnpm verify --tier=push` before pushing, and `pnpm verify --tier=nightly` for coverage, mutation, golden parity, audits, and the e2e smoke.
The nightly CI job also runs the SonarQube Cloud scan and fails on the quality gate.
Astro 7 requires Node 22.23.4 or newer; CI pins Node 22.23.5.
The tiers and their exact steps live in [`scripts/verify.mjs`](scripts/verify.mjs).
Never pass a check by adding a suppression, skip, ignore, or focused test; `scripts/no-suppressions.mjs` fails on those. Fix the cause.
For UI changes, verify the real browser flow at relevant desktop and mobile viewports and inspect the rendered result, console, and layout behavior.

## Stable Architecture Boundaries

The stable boundaries and their reasons live in the rule files, so they have one home.
Read the matching rule before changing one:

| Boundary | Rule |
|---|---|
| Auth and Supabase access | [`20`](.agents/rules/20-auth-boundaries.agents.md) |
| Local persistence and event history | [`30`](.agents/rules/30-eventstore-boundaries.agents.md) |
| Sync, restore, and ownership | [`33`](.agents/rules/33-sync-boundaries.agents.md) |
| Roadmap and progress engines | [`41`](.agents/rules/41-roadmap-engine.agents.md) |
| Router basename | [`12`](.agents/rules/12-react-router-basename.agents.md) |
| Shared visual primitives | [`reference/14`](.agents/rules/reference/14-design-token-package-exports.agents.md) |
| Onboarding and booking | [`reference/40`](.agents/rules/reference/40-onboarding-flow.agents.md) |

## `.work/` Safety and Lifecycle

`.work/` is tracked intentionally.
Never add `.work/` to `.gitignore`.
Never run `git clean -fdx` at the repository root.

Follow [`.work/README.md`](.work/README.md) for the planner, developer, verifier, and archive workflow.
When work changes state, update the affected status row and the active plan's `VERIFICATION.md` in the same task.
Keep durable specifications separate from volatile execution state.
Plan phases commit in two steps: the phase commit carries the code, tests, and the phase's plan status plus task journal updates; a follow-up `docs(work): record ... SHA` commit then records the phase commit's SHA.

## Deployment

The marketing site and React app deploy separately under one apex domain.
The marketing deployment rewrites `/study/*` to the app deployment.
Use [`DEPLOYMENT.md`](DEPLOYMENT.md) as the deployment contract and verify live configuration before changing routing or environment settings.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
