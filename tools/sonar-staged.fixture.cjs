// Runs a copy of the real sonar-staged CLI in a temp directory, next to a fake scanner and a fake Sonar server.
const { execFileSync, spawn } = require('node:child_process')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')

// writes what it was started with to FAKE_SCAN_RECORD, and the report-task.txt a real scan would leave behind
const FAKE_SCANNER = `
const fs = require('node:fs')
const path = require('node:path')
const args = process.argv.slice(2)
const workDir = args.find((a) => a.startsWith('-Dsonar.working.directory=')).split('=')[1]
const record = { args, cwd: process.cwd(), files: fs.readdirSync(process.cwd(), { recursive: true }) }
fs.writeFileSync(process.env.FAKE_SCAN_RECORD, JSON.stringify({ ...record, token: process.env.SONAR_TOKEN }))
fs.mkdirSync(workDir, { recursive: true })
fs.writeFileSync(path.join(workDir, 'report-task.txt'), 'projectKey=k\\nceTaskId=T=1\\n')
process.exit(Number(process.env.FAKE_SCAN_EXIT || 0))
`

// without the GIT_* variables of a surrounding git hook, which would point git at the real repository
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))

function git(cwd, ...args) {
  execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], { cwd, env: cleanEnv })
}

function writeFiles(root, files) {
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), content)
  }
}

function createSandbox() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sonar-staged-cli-'))
  const repo = path.join(root, 'repo')
  for (const dir of ['repo', 'tools', 'tmp']) fs.mkdirSync(path.join(root, dir))
  for (const script of ['sonar-staged.js', 'staged-files.js']) {
    fs.copyFileSync(path.join(__dirname, script), path.join(root, 'tools', script))
  }
  writeFiles(root, { 'node_modules/sonarqube-scanner/bin/sonar-scanner.js': FAKE_SCANNER })
  git(repo, 'init', '-q')
  return { root, repo, record: path.join(root, 'record.json') }
}

function stage(sandbox, files) {
  writeFiles(sandbox.repo, files)
  git(sandbox.repo, 'add', ...Object.keys(files))
}

function commit(sandbox, files) {
  stage(sandbox, files)
  git(sandbox.repo, 'commit', '-q', '--no-verify', '--no-gpg-sign', '-m', 'base')
}

function answer(sonar, url) {
  if (url.pathname === '/api/ce/task') {
    return { task: { status: sonar.taskStatus, errorMessage: sonar.errorMessage } }
  }
  const page = Number(url.searchParams.get('p'))
  return { issues: sonar.pages[page - 1], paging: { total: sonar.total } }
}

/** Fake Sonar server: `requests` records every received URL and authorization header. */
async function startSonar(options = {}) {
  const sonar = { httpStatus: 200, taskStatus: 'SUCCESS', pages: [[]], total: 0, requests: [], ...options }
  let received
  sonar.firstRequest = new Promise((resolve) => (received = resolve))
  const server = http.createServer((request, response) => {
    received()
    const url = new URL(request.url, 'http://localhost')
    sonar.requests.push({ url, authorization: request.headers.authorization })
    response.writeHead(sonar.httpStatus, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify(answer(sonar, url)))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  sonar.url = `http://127.0.0.1:${server.address().port}`
  sonar.close = () => new Promise((resolve) => server.close(resolve))
  return sonar
}

/** Starts the CLI; `done` resolves with its exit code and output. */
function startCli(sandbox, env) {
  const child = spawn(process.execPath, [path.join(sandbox.root, 'tools', 'sonar-staged.js')], {
    cwd: sandbox.repo,
    env: {
      PATH: process.env.PATH,
      HOME: sandbox.root,
      TMPDIR: path.join(sandbox.root, 'tmp'),
      FAKE_SCAN_RECORD: sandbox.record,
      ...env
    }
  })
  const output = { stdout: '', stderr: '' }
  child.stdout.on('data', (chunk) => (output.stdout += chunk))
  child.stderr.on('data', (chunk) => (output.stderr += chunk))
  const done = new Promise((resolve) => child.on('close', (status) => resolve({ status, ...output })))
  return { child, done }
}

/** Calls `use` with a fresh sandbox and fake Sonar server and removes both afterwards. */
async function withSandbox(sonarOptions, use) {
  const sandbox = createSandbox()
  const sonar = await startSonar(sonarOptions)
  try {
    return await use(sandbox, sonar)
  } finally {
    await sonar.close()
    fs.rmSync(sandbox.root, { recursive: true, force: true })
  }
}

/** Stages `staged` (on top of `committed`), runs the CLI against a fake Sonar server and collects what happened. */
function runGate({ committed, staged = { 'src/a.ts': 'one\n' }, unstaged = {}, sonar: options, env } = {}) {
  return withSandbox(options, async (sandbox, sonar) => {
    if (committed) commit(sandbox, committed)
    stage(sandbox, staged)
    writeFiles(sandbox.repo, unstaged)
    const result = await startCli(sandbox, { SONAR_TOKEN: 'secret', SONAR_HOST_URL: sonar.url, ...env }).done
    const scan = fs.existsSync(sandbox.record) ? JSON.parse(fs.readFileSync(sandbox.record, 'utf8')) : undefined
    const leftovers = fs.readdirSync(path.join(sandbox.root, 'tmp'))
    return { ...result, scan, leftovers, requests: sonar.requests }
  })
}

module.exports = { stage, startCli, withSandbox, runGate }
