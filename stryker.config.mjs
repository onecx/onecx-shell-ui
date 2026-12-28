import { GENERATED, NOT_MUTATED_FILES, NOT_MUTATED_SUFFIXES } from './tools/mutation-files.js'

// Mutation testing of the shell sources with the Vitest specs, see docs/testing/mutation.md.

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  plugins: ['@stryker-mutator/vitest-runner'],
  vitest: { configFile: 'vitest.config.mts' },
  mutate: [
    'src/**/*.ts',
    ...NOT_MUTATED_SUFFIXES.map((suffix) => `!src/**/*.${suffix}.ts`),
    ...NOT_MUTATED_FILES.map((file) => `!${file}`),
    `!${GENERATED}**`
  ],
  ignorePatterns: ['.angular', '.nx', 'dist', 'pre_loaders', 'reports'],
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/mutation.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' }
}
