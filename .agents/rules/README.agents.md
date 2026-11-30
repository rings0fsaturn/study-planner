# Project Rules Index

This directory holds the repository rules.
It has two tiers, and the difference is load-bearing.

- **Always loaded.** Rule files directly in `.agents/rules/` are injected into every agent session.
  They stay short and must earn their place.
- **On demand.** Files under `.agents/rules/reference/` are not injected.
  Read the ones the task needs with an explicit path.

## Workflow

1. Read `AGENTS.md` and `.work/STATUS.md` first.
2. Select every always-loaded rule whose trigger matches the task.
3. Read every matching file under `.agents/rules/reference/` by path.
4. Check the rule against the live code when implementation details may have changed.
5. Change rules with the `add-project-rule` skill, not by editing this index alone.

## Always loaded

| Rule | Read when |
|---|---|
| [`10-runtime-and-e2e.agents.md`](10-runtime-and-e2e.agents.md) | Starting services, running Playwright, diagnosing browser failures, or changing Playwright configuration. |
| [`11-playwright-selectors.agents.md`](11-playwright-selectors.agents.md) | Writing or reviewing Playwright locators, especially against Astro dev mode. |
| [`12-react-router-basename.agents.md`](12-react-router-basename.agents.md) | Adding routes, links, redirects, navigation, or route assertions. |
| [`17-logging-and-tracing.agents.md`](17-logging-and-tracing.agents.md) | Changing any code that can fail, retry, or emit diagnostics: logger updates, request-id propagation, and silent-error bans. |
| [`20-auth-boundaries.agents.md`](20-auth-boundaries.agents.md) | Changing authentication behavior, providers, guards, or Supabase auth calls. |
| [`22-fetch-error-normalization.agents.md`](22-fetch-error-normalization.agents.md) | Changing fetch clients, timeouts, retries, or typed service errors. |
| [`30-eventstore-boundaries.agents.md`](30-eventstore-boundaries.agents.md) | Changing event persistence, event shapes, user switching, or local database ownership. |
| [`31-dexie-schema-migrations.agents.md`](31-dexie-schema-migrations.agents.md) | Adding, removing, or changing Dexie tables or indexes. |
| [`33-sync-boundaries.agents.md`](33-sync-boundaries.agents.md) | Changing local-to-cloud sync, snapshots, retry, or restore behavior. |
| [`41-roadmap-engine.agents.md`](41-roadmap-engine.agents.md) | Changing roadmap or booking algorithms, public engine types, or cross-language parity. |
| [`42-assessment-and-practice-generation.agents.md`](42-assessment-and-practice-generation.agents.md) | Changing assessment or practice generation, attempt submission, grading authority, run pointers, or the assessment job/queue contract. |
| [`50-pnpm-build-registry.agents.md`](50-pnpm-build-registry.agents.md) | Running a build when Corepack cannot reach the public npm registry. |
| [`53-wsl-dev-runtime.agents.md`](53-wsl-dev-runtime.agents.md) | Handling stale Vite code on `/mnt/d`, the 9p `node_modules` tax and its symlink layout, env-file loading into dev processes, and background process or `pkill` safety. |

## On demand

Read these by path when the task enters their area.

| Rule | Read when |
|---|---|
| [`reference/13-form-layout.agents.md`](reference/13-form-layout.agents.md) | Building or reviewing forms and field-group spacing. |
| [`reference/14-design-token-package-exports.agents.md`](reference/14-design-token-package-exports.agents.md) | Changing shared CSS exports or imports from the design-token package. |
| [`reference/15-playwright-cli.agents.md`](reference/15-playwright-cli.agents.md) | Using playwright-cli for interactive browser automation, E2E debugging, and test generation or healing. |
| [`reference/16-live-e2e-authoring.agents.md`](reference/16-live-e2e-authoring.agents.md) | Writing live E2E specs against the real stack: skip scoping, ready-state assertions, locator scope, and shared-account cleanup. |
| [`reference/21-auth-testing.agents.md`](reference/21-auth-testing.agents.md) | Testing auth logic or provider behavior. |
| [`reference/32-dexie-testing.agents.md`](reference/32-dexie-testing.agents.md) | Writing tests that use Dexie or IndexedDB. |
| [`reference/34-sync-provider-testing.agents.md`](reference/34-sync-provider-testing.agents.md) | Testing providers that own engines and browser lifecycle listeners. |
| [`reference/35-supabase-migrations-and-rls.agents.md`](reference/35-supabase-migrations-and-rls.agents.md) | Changing Supabase tables, storage, policies, or sync contracts. |
| [`reference/36-supabase-live-stack.agents.md`](reference/36-supabase-live-stack.agents.md) | Pushing migrations or probing the hosted Supabase project: CLI credentials, PostgREST bulk syntax, storage paths, pgmq signatures, and embedding dimensions. |
| [`reference/40-onboarding-flow.agents.md`](reference/40-onboarding-flow.agents.md) | Changing onboarding, roadmap creation, booking generation, or re-entrant setup. |
| [`reference/51-docker-runtime.agents.md`](reference/51-docker-runtime.agents.md) | Running the containerized full stack with the `docker-app` launcher or Docker Compose. |
| [`reference/52-github-cli-and-token.agents.md`](reference/52-github-cli-and-token.agents.md) | Running any `gh` command, using the gitignored token, or diagnosing transient `api.github.com` TLS/EOF failures. |
| [`reference/54-gpu-inference-sidecar.agents.md`](reference/54-gpu-inference-sidecar.agents.md) | Running, building, configuring, or troubleshooting the standalone ROCm GPU inference sidecar, including its demand-start lifecycle. |
| [`reference/60-latex-report-build.agents.md`](reference/60-latex-report-build.agents.md) | Editing or compiling dissertation reports. |
| [`reference/61-tikz-flow-diagrams.agents.md`](reference/61-tikz-flow-diagrams.agents.md) | Creating or revising report architecture and flow diagrams. |
| [`reference/70-ieee-conference-class.agents.md`](reference/70-ieee-conference-class.agents.md) | Configuring or reviewing the IEEE conference document class and preamble. |
| [`reference/71-ieee-conference-authoring.agents.md`](reference/71-ieee-conference-authoring.agents.md) | Editing the IEEE title, authors, abstract, sections, or appendices. |
| [`reference/72-ieee-conference-equations.agents.md`](reference/72-ieee-conference-equations.agents.md) | Adding or reviewing equations in the IEEE paper. |
| [`reference/73-ieee-conference-floats-and-citations.agents.md`](reference/73-ieee-conference-floats-and-citations.agents.md) | Adding or reviewing figures, tables, algorithms, citations, or references in the IEEE paper. |
| [`reference/80-script-dry-run-before-full-runs.agents.md`](reference/80-script-dry-run-before-full-runs.agents.md) | Running any long-running Python operator script, or before spending API or GPU budget on a full run. |
| [`reference/81-code2prompt-prompting.agents.md`](reference/81-code2prompt-prompting.agents.md) | Running code2prompt, assembling LLM prompts from repository slices, or sharing codebase context externally. |

## Maintenance Conventions

- Use the `NN-topic.agents.md` filename pattern with two-digit ordering in both tiers.
- Keep each rule focused on one stable topic.
- Write direct, repository-specific instructions and durable pitfalls.
- Point to live code or canonical documentation instead of copying volatile architecture snapshots.
- Keep each full sentence on its own physical line.
- Put a rule in the always-loaded tier only when ordinary work can violate it silently; otherwise use `reference/`.
- Update this index in the same change whenever a rule is added, renamed, moved, split, removed, or materially repurposed.
- Check changed files for em dash and en dash characters before finishing.
