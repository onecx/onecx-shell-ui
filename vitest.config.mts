/// <reference types="vitest/config" />
import angular from '@analogjs/vite-plugin-angular'
import { join } from 'node:path'
import { defineConfig } from 'vite'

// Every source in src/ counts for coverage, also one that no spec loads. tsconfig.spec.json has to include it.
const measured = ['src/**/*.ts', 'source-patch.loader.js']

// Generated code and test support. sonar-project.properties has to list the same files, except
// the specs. tools/coverage-scope.test.cjs compares both and finds code that is not counted.
const notMeasured = [
  'src/app/shared/generated/**/*',
  'src/**/*.spec.ts',
  'src/**/*.harness.ts',
  'src/**/*.fixtures.ts',
  'src/**/*.fake.ts',
  'src/app/a11y/axe-helper.ts',
  'src/test-setup.ts'
]

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: 'node_modules/.vite/onecx-shell-ui',
  plugins: [angular({ tsconfig: 'tsconfig.spec.json' })],
  resolve: { alias: { src: join(import.meta.dirname, 'src') } },
  test: {
    name: 'onecx-shell-ui',
    watch: false,
    globals: true,
    environment: 'jsdom',
    // Report jsdom errors (e.g. unimplemented navigation) through the console.error that specs can spy on.
    disableConsoleIntercept: true,
    environmentOptions: { jsdom: { url: 'http://localhost/', console: true } },
    setupFiles: ['src/test-setup.ts'],
    // Vite transforms a lazily imported module while the test that imports it is running.
    testTimeout: 30_000,
    include: ['src/app/**/*.spec.ts', 'source-patch.loader.spec.js'],
    // The OneCX libraries must be processed by Vite for vi.mock to reach their imports.
    server: { deps: { inline: [/@onecx\//] } },
    reporters: [
      'default',
      // SonarCloud generic test execution report
      [
        'vitest-sonar-reporter',
        { outputFile: 'reports/sonarqube_report.xml', onWritePath: (path: string) => join(import.meta.dirname, path) }
      ]
    ],
    coverage: {
      enabled: true,
      provider: 'v8',
      reportsDirectory: 'reports/coverage',
      reporter: ['json', 'text', 'lcov', 'text-summary'],
      include: measured,
      exclude: notMeasured,
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 }
    }
  }
})
