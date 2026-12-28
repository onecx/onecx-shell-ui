---
name: verification
description: Use before every commit and before opening or updating a pull request in this repository.
---

# Verification

Run commands from the repository root. **Do this, in order:**

1. Find your rows in section 1. Before anything else, list their command numbers (section 2), one todo each.
2. Always run the check in section 2, step A. It prints `RUN 5 6 7` or `SKIP 5 6 7`.
3. Run every command on your list (5c only after `git commit`; after `SKIP 5 6 7`: not 5, 6, 7, and 8 only after `git commit`), on the final version, **then** commit and report. A one-line fix gets the same
   commands as a large one. Taking an hour is normal: this runs in unattended pipelines, and nobody else runs
   these for you. None of these is a reason to skip one: "small change", "slow", "CI runs it", "a person should
   look", "I checked that one file with `eslint`, `prettier` or `tsc`".

## Setup

- Run `node -v` first. The pull request check uses Node 24. On another version, begin **every** command with
  `export PATH="$(npx -y -p node@24 -c 'dirname "$(command -v node)"'):$PATH";`.
- Run `npm -v`. If its first number is lower than 11, run `npx -y npm@11 ci` wherever these instructions say `npm ci`:
  older versions fail with "package.json and package-lock.json ... are in sync". Do not run `npm install` to fix this,
  although the message says so: it changes `package-lock.json`.
- `npm ci` installs the root and all preloaders. It needs the npm registry, no token. Allow 30 minutes.
- `export NX_DEFAULT_OUTPUT_STYLE=static`, or Nx hides warnings and test counts from an agent. Run long commands in the background and wait. A timeout is not a result.

## 1. What changed?

`git fetch origin main && git diff --stat --merge-base origin/main && git status --short`

| Change                                                          | Commands (section 2) | Also                                  |
| --------------------------------------------------------------- | -------------------- | ------------------------------------- |
| Documentation only (`*.md`, `docs/`)                            | 1                    | nothing else: no lint, tests or build |
| Tests only (`*.spec.ts`)                                        | 1–5, 5b, 5c          | section 3                             |
| Code in `src/`                                                  | 1–7, 5b, 5c          | section 3                             |
| Styles and templates                                            | 1–8                  | section 3                             |
| Preloaders (`pre_loaders/`)                                     | 1–3, 5, 6, 8         | use that version in 8                 |
| Build and dependency files (`package*.json`, bundler, tsconfig) | all                  | use all versions in 8                 |
| Scripts and workflows (`tools/`, `.github/`)                    | 1, 2, `test:tools`   | workflows: not run, not formatted     |
| Deployment values (`helm/`)                                     | 9                    | nothing else                          |
| **Anything else, or in doubt**                                  | all                  | section 3                             |

`1–8` does not include 5b and 5c, `all` does. **8 is also required** for changes to loading, routing or sharing: `src/app/shell/`, `src/main.ts`,
`src/bootstrap.ts`, `src/app/app.module.ts`, `module-federation.config.ts`, `src/scope-polyfill/`. Several rows apply: take all. Added, moved or deleted a source file: follow the Atlas instructions in [AGENTS.md](../../../AGENTS.md).

**9 is also required** if you changed `module-federation.config.ts`, `rspack.config.ts`, `src/app/remotes/`,
`nginx/locations.conf`, a version of `@angular/core` or `@onecx/*`, `slot-names-mapper.ts` or a file that
contains `ocx-slot` or `ocx-shell-slot-group`.

## 2. Commands, fast to slow

Stage **every** changed file first, modified ones too (`git add <files>`): the guardrail and `npm run sonar` see
**staged content only**. `npm run prettier` and `npm run sonar` pass when nothing is staged, also when your change is already committed. The column
"In the PR check?" never decides whether you run a command: run every command on your list, also when it says "yes".

### Step A: run or skip 5, 6 and 7

Run exactly this command. Do not guess the answer.

```sh
r="RUN 5 6 7"; for v in "$CI" "$FORCE_CI_COMMIT_HOOKS"; do case "$v" in ""|false) ;; *) r="SKIP 5 6 7" ;; esac; done; echo "$r"
```

- It prints `RUN 5 6 7`: run those of 5, 6 and 7 that are on your list. Do not add one that is not on your list.
- It prints `SKIP 5 6 7`: do **not** run commands 5, 6 and 7. `git commit` runs them for you. If 8 is on your list,
  run 8 **after** `git commit`.
- Skipping 5, 6, 7 after `SKIP 5 6 7` is the only allowed skip, except 5b with an empty list (section 3). 4, 5b, 5c, 8 and 9 are not 5, 6 or 7: the hook does not run them.
- Never set, change or unset `CI`, `FORCE_CI_COMMIT_HOOKS` or `HUSKY`. Never commit with `--no-verify` or `-n`,
  not for a single command either (`CI= git commit`, `env -u CI ...`), and never change `core.hooksPath`.
- After `SKIP 5 6 7`, `git commit` takes over 30 minutes on a busy machine: run it in the background and wait.
- If `git commit` fails in the hook: fix the cause. If you changed a file, stage it and start again at the first command
  on your list, still without 5, 6 and 7. Then run `git commit` again. Never run the failed command by itself. If the
  cause is a missing `SONAR_TOKEN`, you cannot fix it: do not commit, report it.

### Step B: the commands

| #   | Command                                                                          | Success                                                            | In the PR check? |
| --- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------- |
| 1   | `npm run prettier:all` (whole repository)                                        | exit 0                                                             | yes              |
| 2   | guardrail, see below                                                             | `PASSED` with more than 0 files                                    | yes              |
| 3   | `npm run lint` (`src/` and `pre_loaders/*.ts`)                                   | `0 errors` (warnings exist on main)                                | yes              |
| 4   | `npx vitest run <path to spec> --coverage.enabled=false` while working           | `Tests  N passed`                                                  | part of 5        |
| 5   | `npm run test:ci` (spec types, Vitest, coverage, `test:tools`; 6 GB)             | exit 0, no failed suite, no line starts with `ERROR:`, `ℹ fail 0`  | yes              |
| 5b  | `npm run test:mutation -- --mutate <changed sources>` before `git commit`        | see section 3                                                      | part of 5c       |
| 5c  | `node tools/mutation-gate.js origin/main` after `git commit`                     | exit 0, see section 3                                              | yes              |
| 6   | `npm run build` (preloaders, then shell)                                         | `Successfully ran target build for project onecx-shell-ui`, exit 0 | yes              |
| 7   | `npm run sonar`                                                                  | `no issues on new or changed lines`                                | Sonar gate       |
| 8   | browser check: the built shell with a mock BFF, [running-app.md](running-app.md) | exit 0, no line `FAIL`                                             | part of it       |
| 9   | `node tools/helm-values.js`, on failure [helm-values.md](helm-values.md)         | `PASSED: helm/values.yaml matches the code`                        | yes              |

- Guardrail (no code files: "not run"): rules and testing rules are in [copilot-instructions.md](../../../.github/copilot-instructions.md).
  It needs a 6 GB heap, or it runs out of memory (exit 134). Allow 15 minutes. Not 0: do not commit.
  Use exactly version `0.0.6`: the pull request check (`.github/workflows/guardrail.yml`) uses the same one.
  ```sh
  NODE_OPTIONS=--max-old-space-size=6144 npx --prefer-offline -y @onecx/guardrail@0.0.6 --staged
  ```
  Changes that are already committed are not staged any more. Check them in a temporary worktree (under a minute,
  your checkout stays untouched):
  ```sh
  base=$(git merge-base HEAD origin/main); d=$(mktemp -d)/check && git worktree add -q --detach "$d" "$base"
  git diff --cached --binary "$base" | git -C "$d" apply --index
  (cd "$d" && NODE_OPTIONS=--max-old-space-size=6144 npx --prefer-offline -y @onecx/guardrail@0.0.6 --staged); rc=$?
  git worktree remove --force "$d"; (exit $rc)   # not 0: do not commit
  ```
- Sonar needs `SONAR_TOKEN`. Without it the command fails for staged `src/` files. After `RUN 5 6 7`: write
  "not run, no token". After `SKIP 5 6 7`: see step A.
  The Sonar quality gate still runs on the pull request and is required.
- On a busy machine: command 3 takes six minutes, 5 eight, 6 over 25 (CI: seconds, one, five).
- Changes to `.npmrc`, `package*.json` or `pre_loaders/` also need the install-script policy (needs npm 12):
  `npx -y -p node@24 -p npm@12 -c 'node .github/scripts/verify-install-script-policy.js'`.
- Commit messages and PR titles: [CONTRIBUTING.md](../../../CONTRIBUTING.md). Give the PR a category label.

## 3. Prove the behaviour

- **Bug fix:** a test that fails without the fix. Keep the new test, take the fix out and run it:
  ```sh
  git diff --merge-base origin/main -- <fixed source files> > /tmp/fix.patch
  git apply -R /tmp/fix.patch && npx vitest run <spec> --coverage.enabled=false   # must FAIL, for the reason of the bug
  git apply /tmp/fix.patch && npx vitest run <spec> --coverage.enabled=false      # must pass
  ```
  If the test passes without the fix, it proves nothing: rewrite it. Never report the bug as covered before that.
- **Changed code or specs:** run commands 5b and 5c and **kill every mutant** in the lines you added or changed. Never
  edit `tools/mutation-accepted.json`. Never write a `// Stryker disable` comment.
  Never rename or delete `src/app/shell/services/permissions-cache.service.ts`: 5c needs it. If your task needs that, stop
  and ask a person. `Timeout` counts as detected but depends on the machine's load, so do not rely on it for your lines. Do this, in order:
  1. Run 5b before `git commit`. `<changed sources>` is a list with commas and without spaces:
     `src/app/path/a.ts,src/app/path/b.ts`. List only `.ts` files under `src/`. Leave out `*.d.ts`, `src/main.ts`,
     `src/bootstrap.ts`, `src/test-setup.ts`, `src/app/a11y/axe-helper.ts` and every file in
     `src/app/shared/generated/`. For a changed `*.spec.ts`, `*.harness.ts`, `*.fixtures.ts` or `*.fake.ts`,
     list the source it tests instead. If the list is empty, skip 5b. Never run 5b without `--mutate`. Handle every
     mutant on your lines that is listed as `Survived` or `NoCoverage`. Ignore the other lines.
     - `NoCoverage`: no test runs this code. Do numbers 1 to 4 of the list "For each uncovered place" in section 4.
     - `Survived`: a test runs this code but does not notice the change. Add or sharpen an assertion on the behaviour. If
       no test can notice the mutant, do step 4.
     - `No tests were executed` instead of mutants: look for `with 0 mutant(s)` in the output. If it is there, there is
       nothing to test: change nothing. If it is not there, no spec loads the source: treat its code like `NoCoverage`.
     - `Failed to start` in the output and no mutants: change nothing and run 5b one more time. If `Failed to start` is
       there again, report 5b as failed and go to step 2.
     - `There were failed tests` or another error instead of mutants: follow section 4.

     After the last mutant: if you changed a file in this step, do step 5 now, before `git commit`. If you changed none,
     go to step 2.

  2. Run every command on your list that is still open, except 5c. After `SKIP 5 6 7`, also leave out 5, 6, 7 and 8. Then
     run `git commit`, then 5c. 5c sees committed changes only. If 5c exits 0, skip steps 3 to 6. After 5c, run 8 if it
     is still open.
  3. If 5c exits 1, first look for `Failed to start` in its output. If it is there, change nothing and run 5c one
     more time. If `Failed to start` is there again, go to step 6. If it is not there, handle only the mutants between
     `## Mutation check: failed` and `## Mutation testing`. Ignore those below `Accepted in` and `Entries of`.
     - Below `The tests noticed these mutants before`: put back the assertion or test you removed or changed. If that
       assertion fails because your task changes the behaviour, do not put it back: add an assertion on the new behaviour.
       If you removed and changed none, change nothing for this mutant and handle the next one.
     - Below `Remove the names of Stryker`: remove every line that contains such a name (`__stryker`, `stryMutAct_`,
       `stryCov_`, `stryNS_`) from the files listed there.
     - Below `A Stryker comment or setting hides these mutants`: remove that comment or setting.
     - Below `No test notices these mutants`: for `NoCoverage` do numbers 1 to 4 of the list "For each uncovered
       place" in section 4. For every other status add or sharpen an assertion on the behaviour. If no test can notice
       the mutant, do step 4.
     - `It could not run` instead of mutants: read the text after it and the output above it, and follow section 4.

     After the last mutant: if you changed a file in this step, do step 5 now. If you changed none, run 5c one more time.
     If it exits 1 again, go to step 6.

  4. A mutant that is not `NoCoverage` and that no test can notice usually means redundant code: simplify the code. If
     that would change the behaviour, leave the mutant and handle the next one.
  5. When step 1 or step 3 sends you here, start again at the first command on your list, with the same rules
     from step A (this replaces the first sentence of section 4). If you already changed files three times for the same
     mutant (same file, same mutator, same code) and it is still listed, change nothing more for it and handle the next
     one. For mutants, this replaces "the same check still fails after three different fixes" in section 4.
  6. Do this step only if step 3 sent you here: do not change code or the list any more. Copy the lines into the pull
     request under "Please look at", and stop. Stop means: report 5c as failed, do not run it again unless you change a
     file later, and go on with the next command on your list. See [mutation.md](../../../docs/testing/mutation.md).
- **New behaviour:** a test that fails if the behaviour is missing. Show it the same way.
- **Refactoring:** existing tests stay unchanged. Otherwise explain every changed test.
- **Command 8 on your list:** your changed lines must run in the browser. Follow
  [running-app.md, "Run your changed lines"](running-app.md#run-your-changed-lines).
- **Visible change:** run command 8 and look at the page with Playwright MCP or
  Chrome MCP, in the state and screen size the change is about.

## 4. When something fails

Command 9 failed: follow [helm-values.md](helm-values.md) instead of this section.

Fix the cause, then repeat that command and every later one. Do not skip, weaken or drop a test, add a suppression
comment, or change a configuration or baseline to get green.

To show a failure is not yours, run the same command on a clean `origin/main` in a separate worktree
(`git worktree add --detach <dir> origin/main`, then `npm ci`). Report it with both outputs.

`ERROR: Coverage for … does not meet global threshold (100%)`: some code has no test. This command prints it. Under the
line `SF:<file>`, `DA:<line>,0` is an uncovered line, `BRDA:<line>,…` an uncovered branch, `FNDA:0,<name>` an uncovered
function (its line is in `FN:<line>,<name>` below the same `SF:` line in that report). A file with only its `SF:` line is complete.

```sh
grep -E '^SF:|^DA:[0-9]+,0|^BRDA:.*,(0|-)$|^FNDA:0,' reports/coverage/lcov.info
```

For each uncovered place:

1. Find what runs the code. Callers in files are printed by `git grep -n "<function name>"`. Do not count the line that
   defines the function, nor specs (`*.spec.*`) and test support (`*.harness.ts`, `*.fixtures.ts`, `*.fake.ts`). Also
   count: Angular (`ng…` methods, `intercept`, guards), a template (`*.html`), the browser (event listeners), and the
   import of the file for code outside a function. The build runs every export and callback of the `*.config.ts` files
   in `pre_loaders/`, of `source-patch.loader.js`, and needs `loadSharedPackages`: never delete these.
2. If something runs the code, add a test that goes through it, with an input that reaches the uncovered place, and
   check the result. Specs run only in `src/app/`, directly in `pre_loaders/` (not in a
   subfolder of it) and in `source-patch.loader.spec.js`.
3. If nothing runs the code, delete it. If no input can reach a branch, delete the condition and that branch, and keep
   the branch that runs. Example: the condition of `if (a) { b() }` is always true: only `b()` stays. Do not reach
   it from a test through private access (`as any`, `['name']`) or a new export.
4. If you are not sure whether something runs the code, do not delete it. Stop and ask a person.
5. Stage your changes and start again at the first command on your list, with the same rules from step A.

Never add a coverage ignore comment (`v8 ignore`, `c8 ignore`, `istanbul ignore`, `node:coverage`). Do not change
`vitest.config.mts`. Only two exceptions: you undo your own change of it, or a person asked you to change one of its lists
(see "A person asked for this change of a list" below).

`ERROR: code is not counted`: each line below it is `<file>: <message>`. Do the fix for that message from the table in
[vitest.md](../../../docs/testing/vitest.md#code-that-would-not-be-counted), then do number 5 above.

`ERROR: coverage-scope could not run: <reason>`: take the first point that is true.

- The reason ends with `` run `npm run test:ci` ``: run that command.
- The reason names a `tsconfig.json`: run `git diff --merge-base origin/main -- <path of that tsconfig.json>`.
  - It prints lines: correct your change in that file, then do number 5 above.
  - It prints nothing: you did not change the file. Stop and ask a person.
- Anything else: stop and ask a person.

If the name of a failed test contains one of these texts, do the steps below:

- `the threshold is 100%`
- `leave out the same files`
- `passes the lists of sonar-project.properties`

1. Run this command. If it prints nothing, stop and ask a person.
   ```sh
   git diff -U30 --merge-base origin/main -- vitest.config.mts sonar-project.properties .github/workflows/build.yml .github/workflows/sonar-pr.yml
   ```
2. Read the changed lines: those that start with one `+` or one `-`. The lines around them show which list they belong
   to. If you cannot tell, stop and ask a person. Take the first point that is true:
   - A changed line belongs neither to `thresholds` nor to one of the lists `measured`, `notMeasured`, `sonar.exclusions`,
     `sonar.coverage.exclusions`, `sonarExclusions` and `sonarCoverageExclusions`: stop and ask a person. The command
     below would also undo that line.
   - A person asked for a change of the threshold: stop and ask that person.
   - A person asked for this change of a list: do not undo it. Make it in every place that
     [vitest.md](../../../docs/testing/vitest.md#code-that-would-not-be-counted) names for that list.
   - Nobody asked for the change: undo it with this command:
     ```sh
     git checkout "$(git merge-base HEAD origin/main)" -- vitest.config.mts sonar-project.properties .github/workflows/build.yml .github/workflows/sonar-pr.yml
     ```
3. Stage your changes and start again at the first command on your list, with the same rules from step A.

A guardrail number over its limit may stay but not grow: move code into a new file, keep the test, or ask.
**Stop and ask a person** (except for the "Known failure" in [running-app.md](running-app.md#run-your-changed-lines)) when: the same check still fails after three different fixes; it also fails on main;
passing would need a configuration, baseline, suppression or weaker test; or the intended behaviour is unclear.

## 5. Evidence for the pull request

Put this into the description. Use only results of the final version: after any edit, run again. A check you
did not run is "not run", never "passed". The same holds for commit hooks: without their output in front of you,
do not say that they ran.

After `SKIP 5 6 7`, report 5, 6 and 7 from what `git commit` printed: command `git commit (hook)`, result the line
`OK: build`, `OK: test:ci` or `OK: sonar`. A check without its `OK:` line is not "passed".

```md
## Verification

Commit: <sha> · Node <version>

| Check  | Command | Result                               |
| ------ | ------- | ------------------------------------ |
| <name> | `<cmd>` | passed/failed: <the line that says>  |
| <name> | `<cmd>` | not run: <the error that stopped it> |

**Behaviour:** <test name; its result without the change and with it; or screenshots>
**Changed lines run:** <after command 8: the `VERIFY` lines it printed, per run>
**Not checked:** <what and why>
**Please look at:** <what a person should check>
```
