# Mutation testing with Stryker

[Stryker](https://stryker-mutator.io) changes the sources in small ways ("mutants") and runs the [Vitest specs](vitest.md)
against each change. A mutant that no spec notices points at a missing or weak assertion.

## Commands

| Command                                                  | Mutates                                               |
| -------------------------------------------------------- | ----------------------------------------------------- |
| `npm run test:mutation`                                  | every source                                          |
| `npm run test:mutation -- --mutate src/app/path/file.ts` | the listed files                                      |
| `node tools/mutation-gate.js origin/main`                | what the pull request check mutates, with its verdict |

The HTML and JSON reports are written to `reports/mutation/`. The settings are in `stryker.config.mjs`: every `.ts`
file under `src/` is mutated, except test code (specs, harnesses, fixtures, fakes, `src/test-setup.ts`,
`src/app/a11y/axe-helper.ts`), type declarations, generated clients and the start files `src/main.ts` and
`src/bootstrap.ts`. The lists are in `tools/mutation-files.js`.

## Pipelines

| Workflow               | When          | Mutates                                                                 | Fails on undetected mutants |
| ---------------------- | ------------- | ----------------------------------------------------------------------- | --------------------------- |
| `mutation-pr.yml`      | pull requests | changed sources, and sources whose tests changed (matched by file name) | yes, see below              |
| `mutation-nightly.yml` | every night   | every source                                                            | no, it only reports         |

Both show the score and the undetected mutants in the run summary and upload the report as `mutation-report`.

## The pull request check

The check is called `mutation-check`. It runs on every pull request and passes without running Stryker if
there is nothing to mutate, unless rule 4 or an invalid `tools/mutation-accepted.json` applies.
`Killed` and `Timeout` count as detected. Every other status counts as undetected: `Survived`, `NoCoverage`, and errors
such as `RuntimeError`, for which the summary shows the reason. Ignored mutants are rule 3 and the static ones below. The
check fails when:

1. **A line the pull request adds or changes has an undetected mutant.** A mutant that spans several lines counts if one
   of them changed, or if lines were deleted between them. Moved and re-indented code counts as changed. Undetected
   mutants on other lines are listed and do not fail.
2. **The pull request makes its tests notice less.** If it changes, moves or deletes an existing spec, harness, fixture
   or fake, the undetected mutants of the source it is named after are compared with a run on the merge base. A mutant
   that the merge base detects fails the check. Moving, renaming or splitting specs passes as long as they still detect
   the same mutants. The merge base only runs if there is something to compare. If its tests fail, so does the check.
3. **A Stryker comment or setting hides a mutant**, for example `// Stryker disable`.
4. **A changed file under `src/` contains a name that Stryker uses in mutated code**, such as `__stryker__`: a spec could
   detect the mutation run with it.
5. **Stryker crashes or writes no report**, or `tools/mutation-accepted.json` is invalid. For
   every such reason, the summary shows `It could not run` and the reason.

The report also contains `permissions-cache.service.ts`: Stryker reports sources without any test correctly only if it
mutates a tested one as well. The check ignores that source unless the pull request changes it or its tests.

A mutant is static if no test runs its code itself: constants, and everything a spec calls in `beforeAll`, in a
`describe` body or at the top of the file. Stryker cannot tell which tests such code belongs to, so each static mutant
runs against all tests that load its file. To save time, the first run ignores them. A second run then judges those that
can fail the check: on added or changed lines, and in sources whose tests changed. Code called in `beforeAll` is judged
like any other, but calling it in `it` or `beforeEach` is faster. A new constant needs a test that notices its value. The
summary shows how many static mutants on other lines were ignored; the nightly run includes them. After
a second run, `reports/mutation/` holds its report and `reports/mutation-first-run/` that of the first.

If the check fails because the machine was overloaded (a worker did not start, a timeout), rerun it. If the job takes
longer than 120 minutes, rerun it or split the pull request.

It does not check:

- Deleted code itself. If a whole statement is deleted, only the mutants around the gap are checked.
- Templates, styles, the metadata in decorators such as `@Component`, the start files (`src/main.ts`, `src/bootstrap.ts`)
  and generated code. The summary lists changed files under `src/` that are neither mutated nor tests.
- Code in `*.harness.ts`, `*.fixtures.ts` and `*.fake.ts`: it counts as test code, also if it contains production logic.
  `npm run test:ci` fails if production code imports such a file (`tools/coverage-scope.js`).
- Tests without a source of the same name, such as the accessibility and stylesheet specs. The summary lists the changed
  ones. A spec that is the only one to test a differently named source is not compared for that source either.
- Changes to the shared test setup (`src/test-setup.ts`, `vitest.config.mts`, `stryker.config.mjs`) without a changed
  source or test.

### Accept a mutant that no test can notice

First simplify the code: such a mutant usually means that the code is redundant. If that is not possible, a person can
accept the mutant in `tools/mutation-accepted.json`. An agent must never edit that file; `tools/` needs the
approval of a code owner.

```json
[
  {
    "file": "src/app/path/file.ts",
    "mutator": "ConditionalExpression",
    "original": "if (cache.has(key)) {",
    "mutated": "if (false) {",
    "reason": "The cache only saves time, the result is the same."
  }
]
```

The summary of the failed check shows the values: `original` is the whole source line (all lines for a mutant that spans
several), `mutated` the same text with the mutant. An entry accepts one mutant, wherever the line moves. If equal lines
have the same undetected mutant, each needs an entry, otherwise none is accepted. When the line changes, the entry no
longer matches: the summary lists such entries, and a person removes them.
