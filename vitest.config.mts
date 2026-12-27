/// <reference types="vitest/config" />
import angular from '@analogjs/vite-plugin-angular'
import { join } from 'node:path'
import { defineConfig } from 'vite'

// Never measured for coverage.
const uncovered = [
  'pre_loaders/**',
  'src/main.ts',
  'src/bootstrap.ts',
  'src/scope-polyfill/**',
  'src/app/shared/generated/**'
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
      exclude: [...uncovered, '**/*.scss']
    }
  }
})
