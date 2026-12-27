// Serves the built shell (dist/), the test apps and a mock BFF on one port. No Keycloak, no backend.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { answerBff, BFF_PREFIX } from './bff.mjs'
import { appsDir, preparedApps } from './apps.mjs'

const PORT = Number(process.env.VERIFY_PORT || 5055)
const ORIGIN = `http://localhost:${PORT}`
const DIST = join(process.cwd(), 'dist', 'onecx-shell-ui')
const MODE = process.env.VERIFY_POLYFILL_MODE || 'PERFORMANCE'
if (!['PERFORMANCE', 'PRECISION'].includes(MODE)) throw new Error(`VERIFY_POLYFILL_MODE: unknown value ${MODE}`)
// VERIFY_NO_SCOPE=1: the page looks like a browser without `@scope`, so the shell's scope polyfill runs.
const HIDE_SCOPE = process.env.VERIFY_NO_SCOPE === '1' ? '<script>delete window.CSSScopeRule</script>' : ''
const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.mjs': 'text/javascript',
  '.svg': 'image/svg+xml'
}
// The runtime configuration. environment.ts skips assets/env.json, so it is inlined as window.APP_CONFIG.
const ENV = {
  APP_BASE_HREF: '/',
  IS_SHELL: true,
  AUTH_SERVICE: 'disabled',
  POLYFILL_SCOPE_MODE: MODE,
  MF_PLUGIN_ALLOWED_PACKAGE_GROUPS: '@onecx,@ngrx'
}

function send(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify(body))
}

async function readBody(request) {
  let text = ''
  for await (const chunk of request) text += chunk
  return text ? JSON.parse(text) : {}
}

function sendShellPage(response) {
  const config = `${HIDE_SCOPE}<script>window.APP_CONFIG = ${JSON.stringify(ENV)}</script>`
  const page = readFileSync(join(DIST, 'index.html'), 'utf8').replace('<head>', `<head>${config}`)
  response.writeHead(200, { 'Content-Type': 'text/html' })
  response.end(page)
}

function isFile(path) {
  return existsSync(path) && statSync(path).isFile()
}

function sendFile(response, path) {
  response.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream' })
  createReadStream(path).pipe(response)
}

function serveStatic(response, root, path) {
  const file = join(root, path)
  // "%2f.." survives URL parsing: never leave the folder being served.
  if (resolve(file).startsWith(resolve(root) + sep) && isFile(file)) return sendFile(response, file)
  return send(response, 404, { error: `not found: ${path}` })
}

// Paths without an extension are routes of the shell.
function serveShell(response, path) {
  if (path === '/index.html' || !extname(path)) return sendShellPage(response)
  return serveStatic(response, DIST, path)
}

function sendPlaceholderImage(response) {
  response.writeHead(200, { 'Content-Type': 'image/svg+xml' })
  response.end('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>')
}

async function serveBff(request, response, path) {
  if (/\/(favicon|logo)$/.test(path)) return sendPlaceholderImage(response)
  const context = { apps: preparedApps(), origin: ORIGIN, body: await readBody(request) }
  const answer = answerBff(path, context)
  if (answer) return send(response, 200, answer)
  console.log(`not mocked: ${request.method} ${path}`)
  return send(response, 404, { detail: 'not mocked' })
}

// The apps' own backends are not mocked: every call gets an empty result.
function serveApp(request, response, [id, ...rest]) {
  const path = rest.join('/')
  if (!preparedApps().some((app) => app.id === id)) return send(response, 404, { error: `no app: ${id}` })
  if (path === 'assets/env.json') return send(response, 200, { APP_BASE_HREF: `/${id}/` })
  if (path.startsWith('bff/')) return send(response, 200, { stream: [], totalElements: 0 })
  return serveStatic(response, join(appsDir(), id), path)
}

// Some builds (React) load their assets from the path they are deployed under: /mfe/<productName>/.
function appPathOf(path) {
  const [, prefix, name, ...rest] = path.split('/')
  if (prefix === 'apps') return [name, ...rest]
  const app = prefix === 'mfe' && preparedApps().find((candidate) => candidate.productName === name)
  return app ? [app.id, ...rest] : undefined
}

async function handle(request, response) {
  const path = decodeURIComponent(new URL(request.url, ORIGIN).pathname)
  if (path.startsWith(`${BFF_PREFIX}/`)) return serveBff(request, response, path.slice(BFF_PREFIX.length))
  const appPath = appPathOf(path)
  if (appPath) return serveApp(request, response, appPath)
  if (path === '/assets/env.json') {
    const defaults = JSON.parse(readFileSync(join(DIST, 'assets/env.json'), 'utf8'))
    const unset = Object.fromEntries(Object.keys(defaults).map((key) => [key, '']))
    return send(response, 200, { ...unset, ...ENV })
  }
  return serveShell(response, path)
}

/** Starts the server; resolves once it listens. */
export function startServer() {
  if (!isFile(join(DIST, 'index.html'))) throw new Error(`no shell build in ${DIST}: run "npm run build"`)
  const server = createServer((request, response) => {
    handle(request, response).catch((error) => send(response, 500, { detail: String(error) }))
  })
  return new Promise((ready) => server.listen(PORT, '127.0.0.1', () => ready({ server, origin: ORIGIN })))
}

if (process.argv[1] === import.meta.filename) {
  await startServer()
  console.log(`shell with mock BFF: ${ORIGIN}`)
}
