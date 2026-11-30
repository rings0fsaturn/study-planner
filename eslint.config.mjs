import globals from 'globals'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import testingLibrary from 'eslint-plugin-testing-library'
import importX from 'eslint-plugin-import-x'
import sonarjs from 'eslint-plugin-sonarjs'
import vitest from '@vitest/eslint-plugin'
import astro from 'eslint-plugin-astro'

const IGNORES = [
  '**/dist/**',
  '**/node_modules/**',
  '**/.venv/**',
  '**/__pycache__/**',
  '.work/**',
  'college/**',
  'research/**',
  'graphify-out/**',
  'tmp/**',
  '.dev/**',
  'playwright-report/**',
  'test-results/**',
  'apps/app/public/**',
  'apps/app/src/**/*.d.ts',
  'e2e/pdf/**',
]

const shared = {
  plugins: { sonarjs, 'import-x': importX },
  rules: {
    // Formatting lives in Prettier. These two only fire on style.
    '@typescript-eslint/array-type': 'off',
    '@typescript-eslint/prefer-optional-chain': 'off',
    '@typescript-eslint/restrict-template-expressions': [
      'error',
      { allowNumber: true, allowBoolean: true, allowNullish: true },
    ],
    // Flags async functions that do not await. A style heuristic, not a defect.
    '@typescript-eslint/require-await': 'off',
    'import-x/no-cycle': ['error', { maxDepth: 4, ignoreExternal: true }],
    'import-x/no-duplicates': 'error',
    'sonarjs/no-identical-functions': 'error',
    'sonarjs/no-duplicate-string': 'off',
  },
}

const engines = {
  files: ['packages/progress/src/**/*.ts', 'packages/roadmap-engine/src/**/*.ts'],
  ignores: ['**/*.test.ts'],
  languageOptions: {
    parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
  },
  extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
  ...shared,
  rules: {
    ...shared.rules,
    '@typescript-eslint/no-non-null-assertion': 'off',
  },
}

const app = {
  files: ['apps/app/src/**/*.{ts,tsx}'],
  ignores: ['**/*.test.ts', '**/*.test.tsx'],
  languageOptions: {
    parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    globals: { ...globals.browser, ...globals.es2021 },
  },
  extends: [tseslint.configs.recommendedTypeChecked],
  ...shared,
  plugins: { ...shared.plugins, 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
  rules: {
    ...shared.rules,
    ...jsxA11y.flatConfigs.recommended.rules,
    // The v7 compiler rules are a separate React 19 migration. Keep the two that catch bugs.
    'react-hooks/rules-of-hooks': 'error',
    'react-hooks/exhaustive-deps': 'error',
    '@typescript-eslint/no-misused-promises': [
      'error',
      { checksVoidReturn: { attributes: false } },
    ],
  },
}

const tests = {
  files: ['**/*.test.{ts,tsx}', 'e2e/**/*.spec.ts'],
  languageOptions: {
    globals: { ...globals.node, ...globals.browser, ...globals.es2021 },
  },
  extends: [tseslint.configs.recommended],
  plugins: { vitest, 'testing-library': testingLibrary, 'import-x': importX },
  rules: {
    ...vitest.configs.recommended.rules,
    'vitest/expect-expect': 'error',
    'vitest/no-focused-tests': 'error',
    'vitest/no-disabled-tests': 'error',
    'testing-library/no-await-sync-queries': 'error',
    // The suite asserts layout and DOM structure in a few places on purpose.
    'testing-library/no-container': 'off',
    'testing-library/no-node-access': 'off',
    'import-x/no-duplicates': 'error',
    // E2E specs print evidence blocks to the reporter on purpose.
    'no-console': 'off',
  },
}

const scripts = {
  files: ['**/*.mjs', '**/*.cjs'],
  languageOptions: { globals: { ...globals.node } },
  extends: [tseslint.configs.recommended],
}

export default tseslint.config(
  { ignores: IGNORES },
  engines,
  app,
  tests,
  scripts,
  ...astro.configs.recommended,
  {
    // The barrels are the compatibility surface: they re-export the legacy slot
    // API that the Python parity fixtures still exercise, so the deprecation is
    // advice to callers, not to the barrel itself.
    files: ['packages/*/src/index.ts'],
    rules: { '@typescript-eslint/no-deprecated': 'off' },
  },
)
