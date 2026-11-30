#!/usr/bin/env node
// One entry point for every quality check. The hook, CI, and humans call this.
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const BIN = path.join(ROOT, 'node_modules', '.bin')
const PY_SRC = [
  'packages/py-progress/src',
  'packages/py-roadmap-engine/src',
  'services/intelligence',
  'research/comparison/src',
]

const STEPS = [
  {
    id: 'format:web',
    tiers: ['commit', 'push', 'nightly'],
    cmd: path.join(BIN, 'prettier'),
    args: ['--check', '.'],
  },
  {
    id: 'format:py',
    tiers: ['commit', 'push', 'nightly'],
    cmd: 'uv',
    args: ['run', 'ruff', 'format', '--check', ...PY_SRC],
  },
  {
    id: 'lint:web',
    tiers: ['commit', 'push', 'nightly'],
    cmd: path.join(BIN, 'eslint'),
    args: ['.', '--max-warnings=0'],
  },
  {
    id: 'lint:py',
    tiers: ['commit', 'push', 'nightly'],
    cmd: 'uv',
    args: ['run', 'ruff', 'check', ...PY_SRC],
  },
  {
    id: 'types:py',
    tiers: ['commit', 'push', 'nightly'],
    cmd: 'uv',
    args: ['run', 'mypy', 'packages/py-roadmap-engine/src'],
  },
  {
    id: 'types:web',
    tiers: ['commit', 'push', 'nightly'],
    cmd: 'pnpm',
    args: ['typecheck'],
  },
  {
    id: 'arch:web',
    tiers: ['commit', 'push', 'nightly'],
    cmd: path.join(BIN, 'depcruise'),
    args: [
      '--config',
      '.dependency-cruiser.cjs',
      'apps/app/src',
      'packages/progress/src',
      'packages/roadmap-engine/src',
    ],
  },
  {
    id: 'arch:py',
    tiers: ['commit', 'push', 'nightly'],
    cmd: 'uv',
    args: ['run', 'lint-imports'],
  },
  {
    id: 'no-cheating',
    tiers: ['commit', 'push', 'nightly'],
    cmd: process.execPath,
    args: ['scripts/no-suppressions.mjs'],
  },
  {
    id: 'test:engines',
    tiers: ['commit', 'push', 'nightly'],
    cmd: 'pnpm',
    args: [
      '--filter',
      '@study-tracker/progress',
      '--filter',
      '@study-tracker/roadmap-engine',
      'test',
    ],
  },
  {
    id: 'test:app',
    tiers: ['commit', 'push', 'nightly'],
    cmd: 'pnpm',
    args: ['--filter', 'app', 'test', '--pool=forks'],
  },
  {
    id: 'test:py-progress',
    tiers: ['push', 'nightly'],
    cmd: 'uv',
    args: ['run', 'pytest', 'packages/py-progress/tests', '-q'],
  },
  {
    id: 'test:py-roadmap',
    tiers: ['push', 'nightly'],
    cmd: 'uv',
    args: ['run', 'pytest', 'packages/py-roadmap-engine/tests', '-q'],
  },
  {
    id: 'test:service',
    tiers: ['push', 'nightly'],
    cmd: 'uv',
    args: ['run', 'pytest', 'services/intelligence/tests', '-q'],
  },
  {
    id: 'parity:fixtures',
    tiers: ['nightly'],
    cmd: 'pnpm',
    args: ['test:fixtures'],
  },
  {
    id: 'build:web',
    tiers: ['push', 'nightly'],
    cmd: 'pnpm',
    args: ['build'],
  },
  {
    id: 'coverage:app',
    tiers: ['nightly'],
    cmd: 'pnpm',
    args: ['--filter', 'app', 'test', '--pool=forks', '--coverage'],
  },
  {
    id: 'coverage:progress',
    tiers: ['nightly'],
    cmd: 'pnpm',
    args: ['--filter', '@study-tracker/progress', 'test', '--coverage'],
  },
  {
    id: 'coverage:roadmap',
    tiers: ['nightly'],
    cmd: 'pnpm',
    args: ['--filter', '@study-tracker/roadmap-engine', 'test', '--coverage'],
  },
  {
    id: 'coverage:py',
    tiers: ['nightly'],
    cmd: 'uv',
    args: [
      'run',
      'pytest',
      'services/intelligence/tests',
      '-q',
      '--cov=app',
      '--cov-report=xml:coverage.xml',
    ],
  },
  {
    id: 'mutation:engines',
    tiers: ['nightly'],
    cmd: path.join(BIN, 'stryker'),
    args: ['run', 'stryker.conf.json'],
    cwd: 'packages/progress',
  },
  {
    id: 'audit:web',
    tiers: ['nightly'],
    cmd: 'pnpm',
    args: ['audit', '--prod', '--audit-level', 'high'],
  },
  {
    id: 'e2e:smoke',
    tiers: ['nightly'],
    cmd: path.join(BIN, 'playwright'),
    args: [
      'test',
      '-c',
      'e2e/playwright.config.ts',
      '--project=app',
      'e2e/smoke.spec.ts',
      '--reporter=list',
    ],
    env: { E2E_APP_SERVER: 'vite' },
  },
]

const TIERS = ['commit', 'push', 'nightly']

function parseArgs(argv) {
  const opts = { tier: 'commit', verbose: false, json: false, list: false, only: null }
  for (const arg of argv) {
    if (arg === '--verbose') opts.verbose = true
    else if (arg === '--json') opts.json = true
    else if (arg === '--list') opts.list = true
    else if (arg.startsWith('--tier=')) opts.tier = arg.slice(7)
    else if (arg.startsWith('--only=')) opts.only = arg.slice(7).split(',')
    else throw new Error(`unknown argument: ${arg}`)
  }
  if (opts.tier === 'all') opts.tiers = TIERS
  else if (TIERS.includes(opts.tier)) opts.tiers = [opts.tier]
  else throw new Error(`unknown tier: ${opts.tier} (use ${TIERS.join(', ')} or all)`)
  return opts
}

function runStep(step) {
  return new Promise((resolve) => {
    const started = Date.now()
    const child = spawn(step.cmd, step.args, {
      cwd: path.join(ROOT, step.cwd ?? '.'),
      env: { ...process.env, ...step.env, FORCE_COLOR: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let out = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (out += d))
    child.on('error', (err) => {
      resolve({
        id: step.id,
        status: 'fail',
        exitCode: null,
        durationMs: Date.now() - started,
        output: String(err),
      })
    })
    child.on('close', (code) => {
      resolve({
        id: step.id,
        status: code === 0 ? 'pass' : 'fail',
        exitCode: code,
        durationMs: Date.now() - started,
        output: out,
      })
    })
  })
}

async function pool(items, concurrency, fn) {
  const results = new Array(items.length)
  let next = 0
  async function worker() {
    while (next < items.length) {
      const index = next++
      results[index] = await fn(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker))
  return results
}

function printOutput(result, verbose) {
  const lines = result.output.trimEnd().split('\n')
  const shown = verbose ? lines : lines.slice(0, 40)
  for (const line of shown) console.log(`      ${line}`)
  if (!verbose && lines.length > shown.length)
    console.log(`      ... ${lines.length - shown.length} more lines, rerun with --verbose`)
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))

  if (opts.list) {
    for (const tier of TIERS) {
      const ids = STEPS.filter((s) => s.tiers.includes(tier)).map((s) => s.id)
      console.log(`${tier}: ${ids.join(', ')}`)
    }
    return
  }

  const selected = STEPS.filter((s) => s.tiers.some((t) => opts.tiers.includes(t)))
  const steps = opts.only ? selected.filter((s) => opts.only.includes(s.id)) : selected
  if (!steps.length) throw new Error('no steps selected')

  console.log(`verify: ${opts.tier} (${steps.length} steps)\n`)
  const started = Date.now()
  const results = await pool(steps, 2, async (step) => {
    process.stdout.write(`  run  ${step.id}\n`)
    const result = await runStep(step)
    const seconds = (result.durationMs / 1000).toFixed(1)
    console.log(`${result.status === 'pass' ? '  ok  ' : '  FAIL'} ${step.id} ${seconds}s`)
    return result
  })

  const failed = results.filter((r) => r.status === 'fail')
  const total = ((Date.now() - started) / 1000).toFixed(1)

  if (failed.length) {
    console.log(`\nfailures\n`)
    for (const result of failed) {
      console.log(
        `${result.id}  (${path.relative(ROOT, steps.find((s) => s.id === result.id).cwd ?? '.') || '.'})`,
      )
      printOutput(result, opts.verbose)
      console.log('')
    }
  }

  const evidence = {
    tier: opts.tier,
    startedAt: new Date(started).toISOString(),
    durationMs: Date.now() - started,
    steps: results.map((r) => ({
      ...r,
      output: undefined,
      outputTail: r.status === 'fail' ? r.output.slice(-4000) : undefined,
    })),
  }
  mkdirSync(path.join(ROOT, '.dev', 'verify'), { recursive: true })
  writeFileSync(path.join(ROOT, '.dev', 'verify', 'latest.json'), JSON.stringify(evidence, null, 2))

  console.log(`${results.length - failed.length} passed, ${failed.length} failed in ${total}s`)
  console.log(`evidence: .dev/verify/latest.json`)
  if (opts.json)
    console.log(
      JSON.stringify(
        evidence.steps.map(({ id, status, durationMs }) => ({ id, status, durationMs })),
      ),
    )
  process.exitCode = failed.length ? 1 : 0
}

main().catch((err) => {
  console.error(err.message)
  process.exitCode = 1
})
