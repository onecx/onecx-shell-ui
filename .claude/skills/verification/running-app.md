# Browser check: the shell with a mock BFF

`npm start` alone shows nothing useful without a backend: it sends the browser to Keycloak. [shell-mock/](shell-mock/) serves the
**built** shell, a mock BFF, and real apps as microfrontends, on port 5055 (`VERIFY_PORT` changes it). No
backend, Keycloak or Docker.

**Login:** the mock sets `AUTH_SERVICE: 'disabled'`, the provider in `@onecx/shell-auth` that never redirects.
So all code that runs after the Keycloak login runs here: workspace, profile, permissions, routing and apps.

## Steps

Do all five. **Steps 4 and 5 are both required**, and so is every id your change needs (see "Which apps"):
the time it takes to generate an app is no reason to leave it out.

1. Build. First time: `npm run build`. After a change to `src/` only:
   `npm run build-shell-only && bash copy-preloaders.sh`.
   After `SKIP 5 6 7` (SKILL.md, step A) do not build: `git commit` already built it.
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
returns to the first. Success: every line starts with `PASS` and the exit code is 0. A PASS says the app was started by the expected
Angular version (React: only that it shows text), not that it looks right or that its preloader works: a broken
preloader may show only as a `console:` line or at "shell start". **Every app must show content**: `ng21` and `ng22` show
"Hello World from …", `react19` a welcome page. A blank page is a failure.
On a busy machine a timeout is not a failed app: repeat with `VERIFY_TIMEOUT_MS=200000`.

## Which apps

| Change                                              | ids                        |
| --------------------------------------------------- | -------------------------- |
| one preloader                                       | that version and one other |
| styles, templates, page layout                      | `ng18 ng20`, and look      |
| sharing, loading, routing, preloaders, dependencies | all six                    |

## Reading the result

- `console:` lines do not fail the run. The apps' own backends only return empty results, so some are
  expected, such as a 404 for an app's `styles.css`.
- A `FAIL` or a new `console:` line: run the same ids on a build of `origin/main` to see if it is yours.

## What it does not show

The Keycloak login, token refresh and request headers with a token (the `disabled` provider sends none), real
permissions, menus and other slot contents, themes, saved parameters, and the apps' data. Name these for a person when the change touches them.
