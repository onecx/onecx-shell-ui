# Browser check: the shell with a mock BFF

`npm start` alone shows nothing useful without a backend: it sends the browser to Keycloak. [shell-mock/](shell-mock/) serves the
**built** shell, a mock BFF, and real apps as microfrontends, on port 5055 (`VERIFY_PORT` changes it). No
backend, Keycloak or Docker.

The pull request check `browser-check` (`.github/workflows/browser-check.yml`) does steps 1 to 4 with all six apps. Do
the steps below also yourself: the check does not look at the pages and does not show that your changed lines ran.

**Login:** the mock sets `AUTH_SERVICE: 'disabled'`, the provider in `@onecx/shell-auth` that never redirects.
So all code that runs after the Keycloak login runs here: workspace, profile, permissions, routing and apps.

## Steps

Do all five. **Steps 4 and 5 are both required**, and so is every id your change needs (see "Which apps"):
the time it takes to generate an app is no reason to leave it out.

1. Build. First time: `npm run build`. After a change to `src/` only:
   `npm run build-shell-only && bash copy-preloaders.sh`.
   After `SKIP 5 6 7` (SKILL.md, step A) do not build here: `git commit` already built it. The builds in
   "Run your changed lines" you still do.
2. Prepare the apps once (kept in the temp folder, `VERIFY_APPS_DIR` changes it):
   `node .claude/skills/verification/shell-mock/prepare.mjs ng18 ng19 ng20`

   | id                   | Source                                       | Cost              |
   | -------------------- | -------------------------------------------- | ----------------- |
   | `ng18` `ng19` `ng20` | released OneCX apps from their public images | seconds           |
   | `ng21` `ng22`        | generated with `@onecx/create-workspace`     | 10 to 30 min each |
   | `react19`            | generated with `@onecx/create-workspace`     | 10 to 30 min      |

3. Install a browser once, outside the repository:
   `npm i --prefix /tmp/pw playwright && /tmp/pw/node_modules/.bin/playwright install chromium`
4. Run: `PLAYWRIGHT_DIR=/tmp/pw node .claude/skills/verification/shell-mock/smoke.mjs [ids]` (no ids: all six)

5. Look at it with a browser tool, **Playwright MCP or Chrome MCP**. The smoke run does not replace this. Start
   `node .claude/skills/verification/shell-mock/server.mjs` in the background, open `http://localhost:5055/<id>`
   for each id you ran, take a screenshot and check the page and its console. Also open the page your change is
   about, and use it. Stop the server afterwards. No such tool: the check **failed**; say so and stop.

The smoke run starts the shell, opens each app by in-app navigation (no reload, so the versions share one page), then
returns to the first. Success: the exit code is 0 and no line starts with `FAIL`. An unexpected console error is a `FAIL`.
A PASS says the app was started by the expected Angular version (React: only that it shows text) without an unexpected
console error. It does not say that the page looks right, and not that the preloader shares anything. **Every app must show content**: `ng21` and `ng22` show "Hello World from …",
`react19` a welcome page. A blank page is a failure.
On a busy machine a timeout is not a failed app: repeat with `VERIFY_TIMEOUT_MS=200000`.

## Run your changed lines

A `PASS` does **not** show that your changed lines ran. For changed code under `src/` or `pre_loaders/`, do items a to h
in this order. Item letters are in this section; "Steps, step 4" is in the list above.

a. Run `git status --short` and keep the output.

b. Add a marker directly above each statement you changed, inside the same `{ }`:
`console.error('VERIFY <file> #1')`, with the real file and a new number for each marker.
An import, a type, a template or a style takes no marker: write it under "Not checked".

c. Build. Change in `src/`: `npm run build-shell-only && bash copy-preloaders.sh`. Change in `pre_loaders/`:
`npm run build`. Then do the **smoke run**. Which one depends on this command:

```sh
git diff --merge-base origin/main --name-only | grep -q '^src/scope-polyfill/' && echo POLYFILL || echo NORMAL
```

- `NORMAL`: Steps, step 4, with the ids from "Which apps".
- `POLYFILL`: run these three commands:

  ```sh
  node .claude/skills/verification/shell-mock/prepare.mjs ng18 ng19 ng20 ng21 ng22 react19
  VERIFY_NO_SCOPE=1 VERIFY_POLYFILL_MODE=PERFORMANCE VERIFY_SHOTS_DIR=/tmp/shots-performance PLAYWRIGHT_DIR=/tmp/pw node .claude/skills/verification/shell-mock/smoke.mjs
  VERIFY_NO_SCOPE=1 VERIFY_POLYFILL_MODE=PRECISION VERIFY_SHOTS_DIR=/tmp/shots-precision PLAYWRIGHT_DIR=/tmp/pw node .claude/skills/verification/shell-mock/smoke.mjs
  ```

  Every line that starts with `PASS` or `FAIL` must start with `PASS`, including `PASS polyfill: …`.
  **Known failure:** the `PRECISION` run fails on `origin/main` with `':lang(yi)))' is not a valid selector`.
  If the first `FAIL` is `shell start` and its lines contain `':lang(yi)))' is not a valid selector`, ignore the
  exit code, every `FAIL` and every `uncaught:` or `unexpected console:` line of the `PRECISION` run, including the
  timeouts of the apps. Write "PRECISION: not checked, known failure" under "Not checked" and go on.
  A marker that is missing because of this failure: do not do item e for it, write it under "Not checked" with the
  reason "PRECISION known failure". This one failure does not need a person. Any other `FAIL`: see "Reading the result".

d. Each marker must show up as a line that contains `console: VERIFY <file> #<number>`. A missing marker means that
line did not run.

e. For a missing marker, make one of these changes, and no other. Then build and run again: after an app change, the
commands of that bullet; otherwise the smoke run of item c.

- **A generated app** (`ng21`, `ng22`, `react19`; not `ng18`, `ng19`, `ng20`): put the files to replace into
  `/tmp/verify-overlay`, at their path in the app. For example `/tmp/verify-overlay/src/app/app-entrypoint.component.html`,
  which must still contain `Hello World`. Then run:

  ```sh
  VERIFY_APPS_DIR=/tmp/verify-overlay-apps VERIFY_APP_OVERLAY=/tmp/verify-overlay node .claude/skills/verification/shell-mock/prepare.mjs ng21
  VERIFY_APPS_DIR=/tmp/verify-overlay-apps PLAYWRIGHT_DIR=/tmp/pw node .claude/skills/verification/shell-mock/smoke.mjs ng21
  ```

  After `POLYFILL` in item c, run that second command twice: once with
  `VERIFY_NO_SCOPE=1 VERIFY_POLYFILL_MODE=PERFORMANCE` in front, once with
  `VERIFY_NO_SCOPE=1 VERIFY_POLYFILL_MODE=PRECISION` in front.

- **Backend answers or settings:** edit `.claude/skills/verification/shell-mock/bff.mjs` or `server.mjs`.
- **A click or a DOM change:** use the browser tool (Steps, step 5). Start `server.mjs` with the same
  `VERIFY_NO_SCOPE` and `VERIFY_POLYFILL_MODE` settings as your smoke run. Here the marker shows up in the console
  of the browser tool as `VERIFY <file> #<number>`; that counts for item d.

f. Remove every marker. `git grep -n "VERIFY " -- src pre_loaders` must print nothing.

g. **Bug fix only:** take the fix out, build, and repeat the run that reached your lines (item c or e). Then put the fix back:

```sh
git diff --merge-base origin/main -- <fixed source files> > /tmp/fix.patch
git apply -R /tmp/fix.patch   # then build and run
git apply /tmp/fix.patch      # then build and run
```

The two results must differ: a `FAIL` line, a `console:` line or a screenshot. If they are the same, your setup does
not test the fix: change the test setup with one change of item e, then repeat item g. Still the same after three
setups: write it under "Not checked".

h. Undo your test changes in `shell-mock/` (only those: keep the changes of your task, and keep an answer you added to
`bff.mjs` because of a `not mocked:` line, see "Reading the result"), run
`rm -rf /tmp/verify-overlay /tmp/verify-overlay-apps`, build, and do the smoke run of item c once more.
`git status --short` must show the same output as in item a. Only `bff.mjs` may be added, if you kept such an answer.

**Never commit** a marker or a test change. A line you could not run: write file, line and reason under "Not checked" in
the pull request. Never write that it was tested.

## Which apps

| Change                                              | ids                        |
| --------------------------------------------------- | -------------------------- |
| one preloader                                       | that version and one other |
| styles, templates, page layout                      | `ng18 ng20`, and look      |
| sharing, loading, routing, preloaders, dependencies | all six                    |
| scope polyfill (`src/scope-polyfill/`)              | all six                    |

## Reading the result

- `console:` lines do not fail the run: they are known errors, which end with `(known: <reason>)`, or your markers. The list is
  [known-console-errors.mjs](shell-mock/known-console-errors.mjs).
- `unexpected console:` lines fail the run. Run the same ids on a build of `origin/main`. The line is not there: fix the
  cause. The line is also there: do not fix it, stop and ask a person. Do not add the error to the list: only a person
  decides that. Exception: the `PRECISION` known failure above.
- A line `not mocked: <method> <path>` for an endpoint your change calls: add an answer to `handlers` in
  `shell-mock/bff.mjs` and repeat the run. Keep the answer and commit it with your change, after item h. This is part of
  your change, not a test change.
  `bff.mjs` is a protected file: write under "Please look at" in the pull request that a code owner must approve it.
- A `FAIL`: run the same ids on a build of `origin/main` to see if it is yours.

## What it does not show

The Keycloak login, token refresh and request headers with a token (the `disabled` provider sends none), real
permissions, menus and other slot contents, themes, saved parameters, and the apps' data. Name these for a person when the change touches them.
