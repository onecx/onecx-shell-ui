// The test apps: the catalogue in apps.json and the folder that holds their builds (outside the repository).
import { existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export function appsDir() {
  return process.env.VERIFY_APPS_DIR || join(tmpdir(), 'onecx-shell-verify', 'apps')
}

export function catalogue() {
  const apps = JSON.parse(readFileSync(new URL('apps.json', import.meta.url), 'utf8'))
  return Object.entries(apps).map(([id, app]) => ({ id, ...app }))
}

// Written last, so that a half-copied build or one of an older apps.json entry does not count.
export const MARKER = '.prepared.json'

export function isPrepared(app) {
  const marker = join(appsDir(), app.id, MARKER)
  return existsSync(marker) && readFileSync(marker, 'utf8') === JSON.stringify(app)
}

export function preparedApps() {
  return catalogue().filter(isPrepared)
}
