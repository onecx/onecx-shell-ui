# Unit tests with Vitest

All specs run on [Vitest](https://vitest.dev) with `jsdom`.

## Commands

| Command                                          | Runs                                                                                                     |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `npm test` (`nx test`)                           | all specs with coverage and the Sonar report                                                             |
| `npx vitest run <path> --coverage.enabled=false` | the specs matching `<path>`                                                                              |
| `npx vitest watch --coverage.enabled=false`      | watch mode                                                                                               |
| `npm run test:ci`                                | the spec type check, `nx test`, `node tools/coverage-scope.js` and the tool tests (`npm run test:tools`) |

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
`vitest.config.mts`). The table above the summary names the uncovered lines. Test the missing behaviour, or
delete code that nothing runs: follow the steps for `ERROR: Coverage` in
[section 4 of the verification skill](../../.claude/skills/verification/SKILL.md#4-when-something-fails).

Never add a coverage ignore comment and never lower a threshold: `npm run test:ci` fails with either. If a person asks for
one of them, stop and ask that person. Leave out a file only if a person asks for it: change every place that
[Code that would not be counted](#code-that-would-not-be-counted) names.

Counted are all TypeScript files in `src/` and `pre_loaders/`, also those that no spec loads, and
`source-patch.loader.js` (`measured` in `vitest.config.mts`). Left out are (`notMeasured`):

- generated code: `src/app/shared/generated/` and `pre_loaders/*/src/dummy.ts`
- test support in `src/`: `*.spec.ts`, `*.harness.ts`, `*.fixtures.ts`, `*.fake.ts`, `axe-helper.ts`, `test-setup.ts`
- test support directly in `pre_loaders/`, not in a subfolder: `*.spec.ts`, `*.harness.ts`, `*.fake.ts`

Other code is not counted. It builds, checks or serves the shell:

| Files                                                                                  | Checked by                                                      |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `rspack.*.ts`, `module-federation.config.ts` (only those in the root)                  | the build, the pre-loader parity check                          |
| `scripts/`, `*.sh`                                                                     | the build                                                       |
| `create-dummies.js`, `tools/`, `.github/scripts/*.mjs`, `.claude/skills/atlas/`        | tool tests (`npm run test:tools`), without a coverage threshold |
| `vitest.config.mts`                                                                    | `tools/coverage-scope.test.cjs`                                 |
| `proxy*.js`, `eslint.config.mjs`, `stryker.config.mjs`, `.claude/skills/verification/` | no test, only by using them                                     |

### Code that would not be counted

`npm run test:ci` runs `node tools/coverage-scope.js` after the specs. It prints `ERROR: code is not counted` and one line
`<file>: <message>` for each way in which code escapes the threshold:

| Message                                                           | Fix                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contains a coverage ignore comment`                              | delete the comment, then test or delete the code                                                                                                                                                                                                                                                                          |
| `not measured, code has to be a .ts file`                         | `.tsx` or `.jsx` file: stop and ask a person; other code: rename the file to `.ts`; font, image or text: add its extension to `RESOURCE` in `tools/coverage-scope.js`                                                                                                                                                     |
| `not matched by measured in vitest.config.mts`                    | undo the change of `measured` in `vitest.config.mts`                                                                                                                                                                                                                                                                      |
| `imports <other file>, which is not measured`                     | move the imported code into a new `.ts` file, in `src/` if `<file>` is in `src/`, in `pre_loaders/` if `<file>` is in `pre_loaders/`; for any other `<file>`, ask a person. The name of the new file must not end in `.spec.ts`, `.harness.ts`, `.fixtures.ts` or `.fake.ts`. Import the new file in `<file>` and test it |
| `missing in the coverage report, Vitest did not count it`         | rename the file if its path contains `vite.config.` or `vitest.config.`; otherwise undo the change of `tsconfig.spec.json` or `vitest.config.mts`                                                                                                                                                                         |
| `not listed in src/app/shared/generated/.openapi-generator/FILES` | move the file out of `src/app/shared/generated/` and test it                                                                                                                                                                                                                                                              |
| `no measured file found`                                          | undo the change of `measured` or `notMeasured` in `vitest.config.mts`                                                                                                                                                                                                                                                     |

To undo a change of a file, first run `git diff --merge-base origin/main -- <file>`. If it prints nothing, there is no
change: stop and ask a person. If it also prints a change that the table does not tell you to undo, stop and ask a person.
Otherwise run `git checkout "$(git merge-base HEAD origin/main)" -- <file>`.

`tools/coverage-scope.test.cjs` compares the lists of files that are left out. Do not change `measured` or one of these
lists to make a check pass. If a person asks for a change, change every place of that list in the same commit:

- A `src/` entry of the files without coverage:
  - `notMeasured` in `vitest.config.mts`
  - `sonar.coverage.exclusions` in `sonar-project.properties`, except `*.spec.ts`: Sonar gets the specs from
    `sonar.test.inclusions`
  - `sonarCoverageExclusions` in `.github/workflows/build.yml` and in `.github/workflows/sonar-pr.yml`
- A `pre_loaders/` entry of the files without coverage (Sonar analyses only `src/`):
  - `notMeasured` in `vitest.config.mts`
  - the list in `tools/coverage-scope.test.cjs`
- A file that Sonar does not analyse at all:
  - `sonar.exclusions` in `sonar-project.properties`
  - `sonarExclusions` in `.github/workflows/build.yml` and in `.github/workflows/sonar-pr.yml`
  - the last line of the test `leave out the same files` in `tools/coverage-scope.test.cjs`

### Pre-loaders

The specs in `pre_loaders/*.spec.ts` need the packages of the pre-loaders: run `npm ci` without `--ignore-scripts`. They
load the real configurations. Only what exists inside the webpack build is replaced (`preLoaderBuild` in
`vitest.config.mts`): the Nx and module federation packages by `build-packages.fake.ts`, the generated `dummy.ts` by
`dummy.fake.ts`.

Every folder in `pre_loaders/` is treated as a pre-loader: put shared code and specs directly in `pre_loaders/`. A spec in
a subfolder does not run. For a new pre-loader folder:

1. In `src/app/shell/utils/preloader.utils.ts`, export an entry like `angular22Preloader`. Its `windowKey` is the folder
   name. `pre-loaders.spec.ts` compares the folder with it.
2. In `pre-loaders.spec.ts`, copy an entry of `builds`: the one of `react-19` if `pre_loaders/<folder>/webpack.config.ts`
   contains `module: true`, otherwise the one of `angular-22`. Put the copy where `ls pre_loaders` lists the new folder.
   In the copy, change three values: the folder name; as `uniqueName` the one in `pre_loaders/<folder>/webpack.config.ts`;
   as `devtool` what this command prints:
   ```sh
   f=pre_loaders/<folder>/webpack.config.ts; if grep -q "devtool: 'inherit'" $f || ! grep -qE 'devtool:|createPreloaderWebpackConfig' $f; then echo eval; else echo source-map; fi
   ```
3. Run `grep "singleton = true" pre_loaders/<folder>/module-federation.config.ts`. If it prints nothing, stop and ask a
   person. If it prints lines, change `sharing.spec.ts`:
   - add a line like `['angular-22', '@angular/core', '22.']` to the list of `then there is a single instance`
   - add the folder name to the list of `when rxjs is shared`
4. Run this command:
   ```sh
   grep -oE 'createPreloaderWebpackConfig|new ModifySourcePlugin' pre_loaders/<folder>/webpack.config.ts | sort -u
   ```
   - It prints `createPreloaderWebpackConfig`: add the folder name to the list that starts with `'angular-18'` in
     `libraries` in `source-patches.spec.ts`.
   - It prints only `new ModifySourcePlugin`: add this object at the end of `libraries` in `source-patches.spec.ts`, with a
     comma before it. Its values are those of `angular-22`. Replace each one by the value for the new pre-loader:
     ```ts
     {
       name: 'angular-22', // the folder name
       library: '/node_modules/@openng/optimus-ui/button.mjs', // a path that the first `test` for a UI library accepts
       hook: 'document.createOnecxElement', // the text before `(` in the replacement of `document\\.createElement\\(`
       guard: 'Base.setLoadedStyleName' // a text that the operation with `setLoadedStyleName` replaces
     }
     ```
   - It prints nothing: you are done.

## CI and Sonar

The shared workflow `onecx/ci-angular` (`angular-build.yml`, Node 24) runs `npm ci`, `npm run lint`, `npm run build` and
`npm run test:ci`, and uploads `reports/`. Its Sonar workflows read:

| Report                 | Path                           | Format                       |
| ---------------------- | ------------------------------ | ---------------------------- |
| Coverage (v8 provider) | `reports/coverage/lcov.info`   | lcov, paths relative to root |
| Test execution         | `reports/sonarqube_report.xml` | Sonar generic test execution |

The test execution report is written by `vitest-sonar-reporter` with absolute file paths. No change in
`onecx/ci-angular` is needed.
