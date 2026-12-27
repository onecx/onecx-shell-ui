// Puts test app builds into appsDir(). Usage: node prepare.mjs <id>... (ids from apps.json)
// Released apps are taken from their public images (no Docker needed). Other versions are generated.
// VERIFY_APP_OVERLAY=<dir>: its files are copied over each generated project before the build, and it is built again.
// It needs its own VERIFY_APPS_DIR, so that the changed app never replaces the shared one.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { appsDir, catalogue, isPrepared, MARKER } from './apps.mjs'

const REGISTRY = 'https://ghcr.io'
const OVERLAY = process.env.VERIFY_APP_OVERLAY
const HTML = 'usr/share/nginx/html'
const MANIFESTS = [
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.oci.image.manifest.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
  'application/vnd.docker.distribution.manifest.v2+json'
].join(',')

async function get(url, token) {
  const response = await fetch(url, { headers: { Accept: MANIFESTS, Authorization: `Bearer ${token}` } })
  if (!response.ok) throw new Error(`${response.status} for ${url}`)
  return response
}

async function imageLayers(repository, reference, token) {
  const read = async (ref) => (await get(`${REGISTRY}/v2/${repository}/manifests/${ref}`, token)).json()
  const manifest = await read(reference)
  if (!manifest.manifests) return manifest.layers
  return (await read(manifest.manifests.find((m) => m.platform?.architecture === 'amd64').digest)).layers
}

function unpack(archive, into) {
  try {
    execFileSync('tar', ['-xzf', archive, '-C', into, HTML], { stdio: 'pipe', env: { ...process.env, LC_ALL: 'C' } })
  } catch (error) {
    // Layers of the base image do not contain the web root; anything else is a broken download.
    if (String(error.stderr).includes('Not found in archive')) return
    throw error
  }
  // Images ship read-only folders; the next layer and the copy need to write into them.
  execFileSync('chmod', ['-R', 'u+w', join(into, HTML)])
}

function verified(content, digest) {
  const actual = `sha256:${createHash('sha256').update(content).digest('hex')}`
  if (actual !== digest) throw new Error(`layer ${digest} arrived as ${actual}`)
  return content
}

async function pullImage(image, target) {
  const [repository, reference] = image.includes('@') ? image.split('@') : image.split(':')
  const tokenUrl = `${REGISTRY}/token?scope=repository:${repository}:pull`
  const { token } = await (await fetch(tokenUrl)).json()
  const work = mkdtempSync(join(tmpdir(), 'onecx-image-'))
  for (const layer of await imageLayers(repository, reference, token)) {
    const blob = await get(`${REGISTRY}/v2/${repository}/blobs/${layer.digest}`, token)
    writeFileSync(join(work, 'layer.tgz'), verified(Buffer.from(await blob.arrayBuffer()), layer.digest))
    unpack(join(work, 'layer.tgz'), work)
  }
  // ".wh." files only mark deletions between image layers and are not readable.
  cpSync(join(work, HTML), target, { recursive: true, filter: (file) => !basename(file).startsWith('.wh.') })
  rmSync(work, { recursive: true, force: true })
}

function findRemoteEntry(dir) {
  const hit = readdirSync(dir, { recursive: true }).find((file) => file.endsWith('remoteEntry.js'))
  if (!hit) throw new Error(`no remoteEntry.js below ${dir}`)
  return join(dir, dirname(hit))
}

// A generated Angular app has no start page: give it one, so that a screenshot shows that it runs.
function greet(project, name) {
  const template = join(project, 'src', 'app', 'app-entrypoint.component.html')
  if (!existsSync(template)) throw new Error(`no start template at ${template}`)
  const page = `<h1 style="padding: 2rem">Hello World from ${name}</h1>\n<router-outlet></router-outlet>\n`
  writeFileSync(template, page)
}

function generateApp({ version, flavor, name }, target) {
  const work = mkdtempSync(join(tmpdir(), 'onecx-generate-'))
  const run = (cwd, command, args) => execFileSync(command, args, { cwd, stdio: ['ignore', 'inherit', 'inherit'] })
  run(work, 'npx', ['-y', `@onecx/create-workspace@${version}`, flavor, name])
  if (flavor === 'ngrx') greet(join(work, name), name)
  if (OVERLAY) cpSync(OVERLAY, join(work, name), { recursive: true })
  run(join(work, name), 'npm', ['run', 'build'])
  cpSync(findRemoteEntry(join(work, name, 'dist')), target, { recursive: true })
  rmSync(work, { recursive: true, force: true })
}

async function prepare(app) {
  if (isPrepared(app) && !(OVERLAY && app.generator)) return console.log(`${app.id}: already prepared`)
  const target = join(appsDir(), app.id)
  console.log(`${app.id}: ${app.image ?? `generating with @onecx/create-workspace@${app.generator.version}`}`)
  mkdirSync(appsDir(), { recursive: true })
  rmSync(target, { recursive: true, force: true })
  if (app.image) await pullImage(app.image, target)
  else generateApp(app.generator, target)
  writeFileSync(join(target, MARKER), JSON.stringify(app))
  console.log(`${app.id}: ready in ${target}`)
}

const ids = process.argv.slice(2)
const wanted = catalogue().filter((app) => ids.includes(app.id))
if (ids.length === 0 || wanted.length !== ids.length) {
  console.error(`usage: node prepare.mjs <id>...   ids: ${catalogue().map((app) => app.id)}`)
  process.exit(2)
}
function refuseOverlay() {
  if (!process.env.VERIFY_APPS_DIR) return 'set VERIFY_APPS_DIR to a new folder'
  if (!existsSync(OVERLAY)) return `no such folder: ${OVERLAY}`
  const fixed = wanted.filter((app) => !app.generator).map((app) => app.id)
  return fixed.length > 0 ? `cannot be changed: ${fixed}` : undefined
}
const refused = OVERLAY && refuseOverlay()
if (refused) {
  console.error(`VERIFY_APP_OVERLAY: ${refused}`)
  process.exit(2)
}
for (const app of wanted) await prepare(app)
