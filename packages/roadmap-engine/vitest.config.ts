import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      reportOnFailure: true,
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
      // Measured 86.92% statements, 80.17% branches, 91.42% functions.
      thresholds: {
        lines: 86,
        branches: 79,
        functions: 90,
        statements: 86,
      },
    },
  },
})
