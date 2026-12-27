# Browser check: the shell with a mock BFF

`npm start` alone shows nothing useful without a backend: it sends the browser to Keycloak. [shell-mock/](shell-mock/) serves the
**built** shell, a mock BFF with login disabled, and real apps as microfrontends, on port 5055
(`VERIFY_PORT` changes it). No backend, Keycloak or Docker.

## Steps

1. Build. First time: `npm run build`. After a change to `src/` only:
   `npm run build-shell-only && bash copy-preloaders.sh`.
2. Prepare the apps once (kept in the temp folder, `VERIFY_APPS_DIR` changes it):
   `node .claude/skills/verification/shell-mock/prepare.mjs ng18 ng19 ng20`

   | id                   | Source                                       | Cost              |
   | -------------------- | -------------------------------------------- | ----------------- |
   | `ng18` `ng19` `ng20` | released OneCX apps from their public images | seconds           |
   | `ng21` `ng22`        | generated with `@onecx/create-workspace`     | 10 to 30 min each |
   | `react19`            | generated with `@onecx/create-workspace`     | 10 to 30 min      |

3. Install a browser once, outside the repository:
   `npm i --prefix /tmp/pw playwright && /tmp/pw/node_modules/.bin/playwright install chromium`
4. Run: `PLAYWRIGHT_DIR=/tmp/pw node .claude/skills/verification/shell-mock/smoke.mjs [ids]`

It starts the shell, opens each app by in-app navigation (no reload, so the versions share one page), then
returns to the first. Success: every line starts with `PASS` and the exit code is 0. **Open the screenshots**:
a PASS says the app was started by the expected Angular version and shows its page, not that it looks right.
`ng21` and `ng22` are empty apps: their screenshots are blank, and only their start is checked.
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
- To click around yourself: `node .claude/skills/verification/shell-mock/server.mjs`, open
  `http://localhost:5055/ng20`.

## What it does not show

Login and tokens, real permissions, menus and other slot contents, themes, saved parameters, and the apps'
data. Name these for a person when the change touches them.
