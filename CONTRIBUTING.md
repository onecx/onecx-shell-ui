# Contributing to OneCX Shell UI

## Commit hooks

Commits are validated locally by [Husky](https://typicode.github.io/husky/) hooks. The hooks are the canonical npm Hook Template maintained in [onecx-ai-workflows](https://github.com/onecx/onecx-ai-workflows/tree/main/templates/pre-commit/npm). Update them from there instead of editing them here.

`npm install` (or `npm ci`) installs the hooks through the `prepare` script.

### pre-commit

- `npm run lint` and `npm run prettier` run on every commit. `prettier` checks the staged files only; `npm run prettier:all` checks the whole repository.
- `build`, `test:ci` and `sonar` (plus `test:arch` and `test:a11y` if defined) only run when the `CI` or `FORCE_CI_COMMIT_HOOKS` environment variable is set.
- `test:ci` type-checks the specs, runs the Vitest unit tests with coverage (`nx test`, see [docs/testing/vitest.md](docs/testing/vitest.md)), checks that the coverage counts all code (`node tools/coverage-scope.js`) and runs the tool tests (`npm run test:tools`). It fails when the coverage is below 100%. No browser is needed.
- The hook does not run the mutation tests. Run `npm run test:mutation -- --mutate <changed sources>` yourself. Section 3 of the [verification skill](.claude/skills/verification/SKILL.md#3-prove-the-behaviour) says which files go into `<changed sources>`: no specs, harnesses, fixtures or fakes. Without `--mutate` it mutates every source. See [docs/testing/mutation.md](docs/testing/mutation.md).
- `sonar` analyses the staged source files under `src/` and needs `SONAR_TOKEN` (optionally `SONAR_HOST_URL`).
- `EXTRA_LINT_SCRIPTS` adds more always-run scripts and `EXTRA_QA_SCRIPTS` adds more CI-gated scripts, both as space-separated script names.
- The commit is aborted if any check fails. Fix the reported issues, for example with `npm run format` or `npx prettier --write <file>`, and commit again.

To run the full set of checks locally:

```sh
FORCE_CI_COMMIT_HOOKS=1 git commit
```

### commit-msg

- The commit message is linted with [commitlint](https://commitlint.js.org/) against `.commitlintrc.json` (Conventional Commits). Allowed types: `chore`, `ci`, `docs`, `feat`, `fix`, `refactor`. The subject must be at least 5 characters long. Example: `fix: correct menu item ordering`. The title of a pull request has to follow the same rules: the `title` check uses the same file.
- If `WORKFLOW_FORBIDDEN_TERMS` is set (comma- or newline-separated, case-insensitive), a commit whose message, author or committer contains one of those terms is rejected. If it is not set, the hook prints a note and skips this check.

## Protected files

[.github/CODEOWNERS](.github/CODEOWNERS) lists the files that decide whether a pull request check passes, and `renovate.json`, which decides which dependency updates merge without a person. A pull request that changes one of them needs the approval of a member of `@onecx/onecx-shell` other than its author, once "Require review from Code Owners" is turned on for `main`. GitHub reads the list from the base branch, so a pull request cannot remove its own protection.

- Ordinary source files in `src/` (`.ts`, `.html`, `.css`, `.scss`) have no owner on purpose, except `src/test-setup.ts`. Keep changes to protected files in a separate pull request if you can.
- `package.json` and `package-lock.json` have no owner on purpose, so that dependency updates need no code owner. The check commands in `package.json` are therefore not protected.
- When you add a file that a check reads outside the listed directories, add it to `CODEOWNERS` and to `GATE_FILES` in `tools/codeowners.test.cjs`. That test (`npm run test:tools`) also fails if one of these source files gets an owner.
