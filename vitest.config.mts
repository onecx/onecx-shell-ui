/// <reference types="vitest/config" />
import angular from '@analogjs/vite-plugin-angular'
import { dirname, join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

// Every source counts for coverage, also one that no spec loads. Vitest skips a source in src/ that is missing in
// tsconfig.spec.json; tools/coverage-scope.js finds that and other code that is not counted.
const measured = ['src/**/*.ts', 'pre_loaders/**/*.ts', 'source-patch.loader.js']

// Generated code and test support. sonar-project.properties has to list the same files of src/, except the specs.
// tools/coverage-scope.test.cjs compares both.
const notMeasured = [
  'src/app/shared/generated/**/*',
  'src/**/*.spec.ts',
  'src/**/*.harness.ts',
  'src/**/*.fixtures.ts',
  'src/**/*.fake.ts',
  'src/app/a11y/axe-helper.ts',
  'src/test-setup.ts',
  'pre_loaders/*/src/dummy.ts',
  'pre_loaders/*.spec.ts',
  'pre_loaders/*.harness.ts',
  'pre_loaders/*.fake.ts'
]

const preLoaders = join(import.meta.dirname, 'pre_loaders')
const buildPackages =
  /^(@nx\/(angular|react)\/module-federation|@nx\/module-federation\/angular|@nx\/webpack|@module-federation\/enhanced\/webpack)$/

// The pre-loader configurations run inside their own webpack build. This replaces what exists only there.
const preLoaderBuild: Plugin = {
  name: 'pre-loader-build',
  enforce: 'pre',
  resolveId(source, importer) {
    if (!importer?.startsWith(preLoaders)) return undefined
    if (buildPackages.test(source)) return join(preLoaders, 'build-packages.fake.ts')
    if (source === './dummy') return join(preLoaders, 'dummy.fake.ts')
    return source === 'package.json' ? join(dirname(importer), source) : undefined
  }
}

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: 'node_modules/.vite/onecx-shell-ui',
  plugins: [preLoaderBuild, angular({ tsconfig: 'tsconfig.spec.json' })],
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
    include: ['src/app/**/*.spec.ts', 'pre_loaders/*.spec.ts', 'source-patch.loader.spec.js'],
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
