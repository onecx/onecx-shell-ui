// Mutation testing of the shell sources with the Vitest specs, see docs/testing/mutation.md.

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  plugins: ['@stryker-mutator/vitest-runner'],
  vitest: { configFile: 'vitest.config.mts' },
  mutate: [
    'src/app/**/*.ts',
    'src/scope-polyfill/**/*.ts',
    '!src/**/*.spec.ts',
    '!src/**/*.harness.ts',
    '!src/**/*.d.ts',
    '!src/app/shared/generated/**'
  ],
  ignorePatterns: ['.angular', '.nx', 'dist', 'pre_loaders', 'reports'],
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/mutation.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' }
}
