# Unit tests with Vitest

All specs run on [Vitest](https://vitest.dev) with `jsdom`.

## Commands

| Command                                          | Runs                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------ |
| `npm test` (`nx test`)                           | all specs with coverage and the Sonar report                             |
| `npx vitest run <path> --coverage.enabled=false` | the specs matching `<path>`                                              |
| `npx vitest watch --coverage.enabled=false`      | watch mode                                                               |
| `npm run test:ci`                                | the spec type check, `nx test` and the tool tests (`npm run test:tools`) |

A subset of the specs never reaches the coverage thresholds. Without `--coverage.enabled=false` its run fails.

## Setup

- The `test` target is inferred from `vitest.config.mts` by the `@nx/vitest` plugin (see `nx.json`).
- Angular is compiled by `@analogjs/vite-plugin-angular`. `@angular/build:unit-test` is not used: the shell builds with
  rspack, and that builder rejects `vi.mock` of relative imports, which the specs use.
- `describe`, `it`, `expect` and `vi` are globals. Import types such as `Mock` from `vitest`.
- `src/test-setup.ts` initializes the zone-based Angular test environment (unknown elements and properties are errors)
  and provides `matchMedia` and `__FEDERATION__`.
- `fakeAsync` controls timers and zone-patched promises. It does not control native `async`/`await`.

### Dependencies

`vitest` and `@vitest/coverage-v8` 4.1, `vite` 8, `jsdom` 26, `@analogjs/vite-plugin-angular` and
`@analogjs/vitest-angular` 3.2, `@nx/vitest` 23.3, `vitest-sonar-reporter` 3. The `@analogjs` 2.6 releases that Nx 23.3
generates do not work with `@angular/build` 22.3. Vite handles the ESM-only dependencies (for example `d3`).

### Choices that specs rely on

- `jsdom` stays on 26. The scope polyfill only runs when `CSSScopeRule` is missing, and newer versions define it.
- The setup file makes `isTest()` of `@onecx/accelerator` return `true`, because it only recognizes other test runners.
  The OneCX libraries are therefore processed by Vite (`server.deps.inline`).
- The test timeout is 30 s, because a lazily imported module is transformed while the importing test runs.
- Console interception is off, so that specs can spy on the `console.error` that receives jsdom errors.

## Coverage

`npm test` and `npm run test:ci` fail when statements, branches, functions or lines are below 100% (`thresholds` in
`vitest.config.mts`). The table above the summary names the uncovered lines. For each of them:

1. If a caller can reach the line, test the behaviour through that caller. Angular, templates and the browser are
   callers too.
2. If no caller can reach the line, delete it. Do not test it through private access.

Do not lower a threshold, add a coverage ignore comment or leave out a file.

Counted are all TypeScript files in `src/`, also those that no spec loads, and `source-patch.loader.js` (`measured` in
`vitest.config.mts`). Left out are (`notMeasured`):

- generated code: `src/app/shared/generated/`
- test support: `*.spec.ts`, `*.harness.ts`, `*.fixtures.ts`, `*.fake.ts`, `axe-helper.ts` and `test-setup.ts`

Other code outside `src/` is not counted. It builds, checks or serves the shell, or preloads the libraries of
microfrontends:

| Files                                                                      | Checked by                                                                                                                                        |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pre_loaders/`                                                             | the build, tool tests of the webpack configurations and the theme listener patch, and for the shell's Angular version the pre-loader parity check |
| `rspack.*.ts`, `module-federation.config.ts`                               | the build, the pre-loader parity check                                                                                                            |
| `scripts/`, `*.sh`                                                         | the build                                                                                                                                         |
| `create-dummies.js`, `tools/`, `.github/scripts/`, `.claude/skills/atlas/` | tool tests (`npm run test:tools`), without a coverage threshold                                                                                   |
| `vitest.config.mts`                                                        | `tools/coverage-scope.test.cjs`                                                                                                                   |
| `proxy*.js`, `eslint.config.mjs`, `stryker.config.mjs`                     | no test, only by using them                                                                                                                       |

### Code that would not be counted

`tools/coverage-scope.test.cjs` (part of `npm run test:ci`) fails when code escapes the threshold:

| Message                                                           | Fix                                                                                                                                          |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `contains a coverage ignore comment`                              | delete the comment, then test or delete the code                                                                                             |
| `not measured, code in src/ has to be a .ts file`                 | code: rename the file to `.ts`; font, image or text: add its extension to `RESOURCE` in `tools/coverage-scope.js`                            |
| `is test support and not measured`                                | move the imported code into a new `.ts` file whose name does not end in `.spec.ts`, `.harness.ts`, `.fixtures.ts` or `.fake.ts`, and test it |
| `is outside src/ and not measured`                                | move the imported code into `src/` and test it                                                                                               |
| `not listed in src/app/shared/generated/.openapi-generator/FILES` | move the file out of `src/app/shared/generated/` and test it                                                                                 |
| `not included by tsconfig.spec.json`                              | undo the change of `tsconfig.spec.json`                                                                                                      |
| `no measured file found`                                          | undo the change of `measured` in `vitest.config.mts`                                                                                         |

The same test compares the lists of files that are left out. Do not change a list to make a check pass. If a person asks
for a change, change all four places in the same commit:

- `notMeasured` in `vitest.config.mts`
- `sonar.coverage.exclusions` in `sonar-project.properties`, without the specs: Sonar gets them from
  `sonar.test.inclusions`
- `sonarCoverageExclusions` in `.github/workflows/build.yml`
- `sonarCoverageExclusions` in `.github/workflows/sonar-pr.yml`

## CI and Sonar

The shared workflow `onecx/ci-angular` (`angular-build.yml`, Node 24) runs `npm ci`, `npm run lint`, `npm run build` and
`npm run test:ci`, and uploads `reports/`. Its Sonar workflows read:

| Report                 | Path                           | Format                       |
| ---------------------- | ------------------------------ | ---------------------------- |
| Coverage (v8 provider) | `reports/coverage/lcov.info`   | lcov, paths relative to root |
| Test execution         | `reports/sonarqube_report.xml` | Sonar generic test execution |

The test execution report is written by `vitest-sonar-reporter` with absolute file paths. No change in
`onecx/ci-angular` is needed.
