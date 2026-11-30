#!/usr/bin/env node
// Fails on any directive that hides a check instead of fixing it.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const PRODUCT = [
  'apps/app/src',
  'apps/marketing/src',
  'packages/progress/src',
  'packages/roadmap-engine/src',
  'services/intelligence/app',
]
const TEST_ROOTS = [
  'apps/app/src',
  'packages/progress/src',
  'packages/roadmap-engine/src',
  'e2e',
  'services/intelligence/tests',
  'packages/py-progress/tests',
  'packages/py-roadmap-engine/tests',
  'scripts',
]
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.py', '.astro'])
const E2E_PREFIX = path.join(ROOT, 'e2e') + path.sep

const SUPPRESSIONS = [
  [/eslint-disable/, 'eslint-disable hides a lint finding'],
  [/@ts-(ignore|expect-error|nocheck)/, 'TypeScript suppression hides a type finding'],
  [/#\s*noqa\b/i, 'noqa hides a lint finding'],
  [/#\s*type:\s*ignore/i, 'type: ignore hides a type finding'],
  [/#\s*pylint:\s*disable/i, 'pylint disable hides a lint finding'],
  [/#\s*pyright:\s*ignore/i, 'pyright ignore hides a type finding'],
]

const CHEATS = [
  [/\.only\(/, 'focused test skips the rest of the suite'],
  [/\b(xit|xdescribe)\s*\(/, 'disabled test'],
  [/\.todo\(/, 'todo test with no assertions'],
  [/(pytest\.skip|mark\.skip|mark\.xfail)\b/, 'skipped or expected-failure test'],
]

function walk(dir, out = []) {
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of entries) {
    if (name === 'node_modules' || name === 'dist' || name === '__pycache__' || name === '.venv')
      continue
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (EXTENSIONS.has(path.extname(name))) out.push(full)
  }
  return out
}

const files = new Set()
for (const dir of new Set([...PRODUCT, ...TEST_ROOTS]))
  for (const file of walk(path.join(ROOT, dir))) files.add(file)

const violations = []
for (const file of files) {
  if (file === import.meta.filename) continue
  const rel = path.relative(ROOT, file)
  const lines = readFileSync(file, 'utf8').split('\n')
  const isTest =
    /\.(test|spec)\.(ts|tsx|js|mjs)$/.test(file) ||
    /\/tests?\//.test(file) ||
    /\/test_[^/]+\.py$/.test(file) ||
    /_test\.py$/.test(file)
  lines.forEach((line, index) => {
    const at = `${rel}:${index + 1}`
    for (const [pattern, message] of SUPPRESSIONS) {
      if (pattern.test(line)) violations.push(`${at}  ${message}`)
    }
    for (const [pattern, message] of CHEATS) {
      if (pattern.test(line)) violations.push(`${at}  ${message}`)
    }
    if (/\.skip\(/.test(line)) {
      // Prettier wraps long skip calls, so inspect the next few lines too.
      const window = lines.slice(index, index + 4).join(' ')
      const gated = /\.skip\(\s*[^)]*?,\s*(['"`])/.test(window)
      if (!gated || !file.startsWith(E2E_PREFIX)) {
        violations.push(`${at}  skip without a reason: ${line.trim().slice(0, 80)}`)
      }
    }
    if (isTest && /^\s*(\/\/|#)\s*((it|test|describe)\(|def test_)/.test(line)) {
      violations.push(`${at}  commented-out test: ${line.trim().slice(0, 80)}`)
    }
  })
}

if (violations.length) {
  console.error(`no-cheating: ${violations.length} violation(s)\n`)
  for (const violation of violations) console.error(`  ${violation}`)
  console.error('\nFix the cause. Do not add a suppression.')
  process.exitCode = 1
} else {
  console.log(`no-cheating: clean (${files.size} files)`)
}
