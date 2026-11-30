import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      reportOnFailure: true,
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
      // Measured 93.95% lines, 90.3% branches, 95.77% functions.
      thresholds: {
        lines: 93,
        branches: 90,
        functions: 95,
        statements: 93,
      },
    },
  },
})
