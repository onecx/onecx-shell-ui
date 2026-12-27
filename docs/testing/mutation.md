# Mutation testing with Stryker

[Stryker](https://stryker-mutator.io) changes the sources in small ways ("mutants") and runs the [Vitest specs](vitest.md)
against each change. A mutant that no spec notices points at a missing or weak assertion.

## Commands

| Command                                                  | Mutates          |
| -------------------------------------------------------- | ---------------- |
| `npm run test:mutation`                                  | every source     |
| `npm run test:mutation -- --mutate src/app/path/file.ts` | the listed files |

The HTML and JSON reports are written to `reports/mutation/`. The settings are in `stryker.config.mjs`: the sources
under `src/app` and `src/scope-polyfill` are mutated; generated clients and test code (specs, harnesses, fixtures and
fakes) are not.

## Pipelines

| Workflow               | When          | Mutates                                                                 |
| ---------------------- | ------------- | ----------------------------------------------------------------------- |
| `mutation-pr.yml`      | pull requests | changed sources, and sources whose specs changed (matched by file name) |
| `mutation-nightly.yml` | every night   | every source                                                            |

Both show the score and the undetected mutants in the run summary and upload the report as `mutation-report`. Neither
fails on undetected mutants.

The pull request run skips static mutants (code that runs when a module is loaded, such as constant definitions),
because each of them needs the whole suite. The nightly run includes them.
