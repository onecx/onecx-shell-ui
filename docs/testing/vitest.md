# Unit tests with Vitest

All specs run on [Vitest](https://vitest.dev) with `jsdom`.

## Commands

| Command                 | Runs                                                                     |
| ----------------------- | ------------------------------------------------------------------------ |
| `npm test` (`nx test`)  | all specs with coverage and the Sonar report                             |
| `npx vitest run <path>` | the specs matching `<path>`                                              |
| `npx vitest watch`      | watch mode, also with `--coverage.enabled=false`                         |
| `npm run test:ci`       | the spec type check, `nx test` and the tool tests (`npm run test:tools`) |

When running a subset, add `--coverage.enabled=false`. Without it the run fails, because a subset never reaches the
coverage thresholds.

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
`vitest.config.mts`). The table above the summary names the uncovered lines. Test the missing behaviour. Remove code that
no caller can reach. Do not lower a threshold or add an ignore comment.

Coverage counts every TypeScript file in `src/`, also a file that no spec loads. `measured` and `notMeasured` in
`vitest.config.mts` define the scope. Three kinds of files are left out:

- generated code: `src/app/shared/generated/`
- test support: `*.harness.ts`, `*.fixtures.ts`, `*.fake.ts`, `axe-helper.ts` and `test-setup.ts`
- files without logic: `src/bootstrap.ts`, `shell-toast.component.bootstrap.ts` and `environment.ts`

Never leave out a file with logic. `sonar.coverage.exclusions` in `sonar-project.properties` lists the same files: change
both together. `tsconfig.spec.json` has to include every source. Vitest skips a file that is missing there, with only a
warning (`Excluding it from coverage`).

## CI and Sonar

The shared workflow `onecx/ci-angular` (`angular-build.yml`, Node 24) runs `npm ci`, `npm run lint`, `npm run build` and
`npm run test:ci`, and uploads `reports/`. Its Sonar workflows read:

| Report                 | Path                           | Format                       |
| ---------------------- | ------------------------------ | ---------------------------- |
| Coverage (v8 provider) | `reports/coverage/lcov.info`   | lcov, paths relative to root |
| Test execution         | `reports/sonarqube_report.xml` | Sonar generic test execution |

The test execution report is written by `vitest-sonar-reporter` with absolute file paths. No change in
`onecx/ci-angular` is needed.
