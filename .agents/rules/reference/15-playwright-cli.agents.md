---
name: playwright-cli
description: Use playwright-cli for interactive browser automation, debugging E2E tests, and the plan-to-generate-to-heal Playwright test workflow.
---

# Playwright CLI

Use `playwright-cli` for interactive browser work: open a page, snapshot it, click and type, inspect console or requests, mock routes, and record traces.
The command catalog lives in `~/.agents/skills/playwright-cli/SKILL.md`.
Read that file and its `references/` before relying on a command you have not used here.
This rule records only what is specific to this host and repository.

## Host prerequisite

Export `LD_LIBRARY_PATH` before every run.
The cached Chromium needs the NSS and ALSA libraries extracted under `$HOME/.local/chrome-deps`:

```bash
export LD_LIBRARY_PATH="$HOME/.local/chrome-deps/usr/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
```

Always pass `--browser=chromium`.
The default channel is the system `chrome` install, which does not exist on this host, so a bare `open` fails with `Chromium distribution 'chrome' is not found`.

The binary resolves from `/home/user/.local/node/bin/playwright-cli` and matches the repository Playwright 1.59.1 runtime.
It manages its own browser sessions, so it needs no dedicated Chromium harness and no CDP endpoint setup.

## Interacting with the page

Snapshot refs such as `e13` come from the current snapshot and change between runs.
Role and label targets are stable and preferred, matching [`11-playwright-selectors.agents.md`](../11-playwright-selectors.agents.md):

```bash
playwright-cli click "getByRole('button', { name: 'Continue' })"
```

Use `-s=<name>` for named sessions and `playwright-cli list` to see them.

## Debugging a failing Playwright test

Run a single test with the CLI debugger in the background, then attach:

```bash
PLAYWRIGHT_HTML_OPEN=never npx playwright test e2e/smoke.spec.ts --debug=cli
# wait for the "Debugging Instructions" block and its tw-XXXX session name
playwright-cli attach tw-XXXX
playwright-cli resume
playwright-cli snapshot
```

Every action prints the equivalent Playwright TypeScript, which can be pasted into the test.
See `~/.agents/skills/playwright-cli/references/playwright-tests.md` for the full flow.
Stop the background test run after fixing the test.

## Test generation and healing

Use the plan, generate, heal workflow from `~/.agents/skills/playwright-cli/references/test-generation.md`.
Write the scenario spec to `specs/<feature>.plan.md`, walk the steps with the CLI, and collect the generated TypeScript into one test file per scenario.
Heal failures one at a time through the same attach flow.

## Artifacts and safety

`playwright-cli` writes snapshots, console logs, and traces to `.playwright-cli/` in the working directory.
That directory is gitignored and local to the run; leave it alone.
Never commit `state-save` output that contains real session credentials.

## WSL notes

No `--remote-debugging-port=9222` setup is needed; `playwright-cli` launches the Playwright-cached Chromium itself.
If the host reports an unsupported Ubuntu label, use the `PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=ubuntu24.04-x64` workaround from [`53-wsl-dev-runtime.agents.md`](../53-wsl-dev-runtime.agents.md).
Restart the managed runtime after editing app source before browser verification, because Vite on WSL does not reliably watch `/mnt/d`.
