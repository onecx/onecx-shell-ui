// Loads the built shell in a browser and navigates through the prepared test apps without a page reload.
// Usage: node smoke.mjs [<id>...]   no id: every app of apps.json.   PLAYWRIGHT_DIR: folder whose node_modules has "playwright".
// VERIFY_NO_SCOPE=1: the shell page hides `@scope` support (see server.mjs), so the shell's scope polyfill runs.
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { catalogue, preparedApps } from './apps.mjs'
import { consoleLine, knownReason } from './known-console-errors.mjs'
import { startServer } from './server.mjs'

// Raise VERIFY_TIMEOUT_MS on a slow or busy machine.
const TIMEOUT = Number(process.env.VERIFY_TIMEOUT_MS || 60000)
const SHOTS = process.env.VERIFY_SHOTS_DIR || join(tmpdir(), 'onecx-shell-verify', 'screenshots')

const NO_SCOPE = process.env.VERIFY_NO_SCOPE === '1'

// Without `@scope` support the shell wraps its styles in `@supports (@scope …)`; the polyfill must replace all of those.
async function polyfillRewroteStyles(page) {
  const { hidden, left } = await page.evaluate(() => ({
    hidden: typeof CSSScopeRule === 'undefined',
    left: [...document.querySelectorAll('style')]
      .flatMap((style) => [...(style.sheet?.cssRules ?? [])])
      .filter((rule) => rule instanceof CSSSupportsRule && rule.conditionText.includes('@scope')).length
  }))
  const passed = hidden && left === 0
  console.log(`${passed ? 'PASS' : 'FAIL'} polyfill: ${left} @supports(@scope) rules left, @scope hidden: ${hidden}`)
  return passed
}

function loadPlaywright() {
  const base = process.env.PLAYWRIGHT_DIR ? join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url
  return createRequire(base)('playwright')
}

// The shell asks every app for styles.css; released apps without that file answer 404 in production too.
function isBrokenFile(response) {
  const url = response.url()
  return response.status() >= 400 && /\.(js|css|json)(\?|$)/.test(url) && !url.endsWith('/styles.css')
}

function watch(page) {
  const seen = { errors: [], console: [] }
  page.on('pageerror', (error) => seen.errors.push(`uncaught: ${error.message}`))
  page.on('console', (message) => message.type() === 'error' && seen.console.push(consoleLine(message)))
  page.on('requestfailed', (request) => seen.errors.push(`request failed: ${request.url()}`))
  page.on('response', (response) => {
    if (isBrokenFile(response)) seen.errors.push(`${response.status()} ${response.url()}`)
  })
  return seen
}

function describe(line) {
  const reason = knownReason(line)
  return reason ? `console: ${line.slice(0, 200)} (known: ${reason})` : `unexpected console: ${line.slice(0, 1000)}`
}

// Prints and forgets what was seen since the last report. Errors and unknown console errors fail the step.
function report(label, seen, failure) {
  const errors = [failure, ...seen.errors.splice(0)].filter(Boolean)
  const logged = [...new Set(seen.console.splice(0))]
  const passed = errors.length === 0 && logged.every(knownReason)
  console.log(`${passed ? 'PASS' : 'FAIL'} ${label}`)
  for (const line of [...errors, ...logged.map(describe)]) console.log(`  ${line}`)
  return passed
}

// Runs in the browser: the app element was bootstrapped by the expected Angular version and shows its page.
function isRendered({ elementName, angular, expectText }) {
  const element = document.querySelector(elementName)
  if (!element?.querySelector('*')) return false
  if (angular && !element.getAttribute('ng-version')?.startsWith(`${angular}.`)) return false
  const text = element.innerText.trim()
  if (!text || text.includes('UNAUTHORIZED')) return false
  return !expectText || text.includes(expectText)
}

async function openApp(page, app) {
  await page.evaluate((path) => {
    history.pushState({}, '', path)
    // The router listens to popstate; a bare pushState right after the start is ignored.
    dispatchEvent(new PopStateEvent('popstate', { state: {} }))
  }, `/${app.id}`)
  await page.waitForFunction(isRendered, app)
  await page.waitForTimeout(1500)
  if (page.url().includes('remote-loading-error-page')) throw new Error('the shell shows the loading error page')
}

async function visit({ page, seen }, app, label) {
  let failure
  await openApp(page, app).catch((error) => (failure = error.message.split('\n')[0]))
  await page.screenshot({ path: join(SHOTS, `${label}.png`) })
  return report(`${label}: ${app.framework}`, seen, failure)
}

async function startShell(page, origin, seen) {
  let failure
  await page.goto(origin)
  await page
    .waitForFunction(() => document.querySelector('ocx-shell-portal-viewport'), null, { timeout: TIMEOUT })
    .catch(() => (failure = `the shell did not render, the browser is at ${page.url()}`))
  await page.waitForTimeout(3000)
  await page.screenshot({ path: join(SHOTS, 'shell.png') })
  return report('shell start', seen, failure)
}

function selectApps(ids) {
  const wanted = ids.length > 0 ? ids : catalogue().map((app) => app.id)
  const prepared = preparedApps()
  const missing = wanted.filter((id) => !prepared.some((app) => app.id === id))
  if (missing.length > 0) throw new Error(`not prepared: ${missing} (run prepare.mjs)`)
  return wanted.map((id) => prepared.find((app) => app.id === id))
}

async function run(ids) {
  const apps = selectApps(ids)
  const { chromium } = loadPlaywright()
  mkdirSync(SHOTS, { recursive: true })
  const { server, origin } = await startServer()
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  page.setDefaultTimeout(TIMEOUT)
  const session = { page, seen: watch(page) }
  if (NO_SCOPE)
    console.log(`mode: @scope hidden, POLYFILL_SCOPE_MODE=${process.env.VERIFY_POLYFILL_MODE || 'PERFORMANCE'}`)
  const results = [await startShell(page, origin, session.seen)]
  for (const [index, app] of apps.entries()) results.push(await visit(session, app, `${index + 1}-${app.id}`))
  // Going back shows whether an app still works after other versions have been loaded.
  if (apps.length > 1) results.push(await visit(session, apps[0], `back-to-${apps[0].id}`))
  if (NO_SCOPE) results.push(await polyfillRewroteStyles(page))
  await browser.close()
  server.close()
  console.log(`screenshots: ${SHOTS}`)
  return results.every(Boolean)
}

process.exitCode = (await run(process.argv.slice(2))) ? 0 : 1
