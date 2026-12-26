const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { git, stagedFiles } = require('./staged-files.js')

const SOURCE_FILE = /^src\/.+\.(?:ts|js|html)$/
// same as sonar.test.inclusions in sonar-project.properties: these files are analysed as tests
const TEST_FILE = /^src\/app\/.+\.spec\.ts$/
const API_TIMEOUT_MS = 30000
const DEFAULT_HOST = 'https://sonarcloud.io'
const ORGANIZATION = 'onecx'
const DEFAULT_PROJECT_KEY = 'onecx_onecx-shell-ui'

/**
 * Parses the `git diff -U0` output of ONE file into the added/changed line ranges of its new side.
 * The file name is known from `git diff --name-only -z`, so no path header is parsed: names with
 * spaces, quotes or non-ASCII characters and diff.noprefix cannot cause a mismatch.
 * Throws when the output has no `diff --git` header (nothing parseable), so a staged file is never skipped silently.
 * A header without hunks (mode change, empty new file, pure deletion) has no new lines and yields no ranges.
 */
function parseHunkRanges(diff, file) {
  if (!/^diff --git /m.test(diff)) {
    throw new Error(`sonar:staged: cannot parse the staged diff of ${file}`)
  }
  const ranges = []
  for (const line of diff.split('\n')) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line)
    if (hunk) {
      const start = Number(hunk[1])
      const count = hunk[2] === undefined ? 1 : Number(hunk[2])
      if (count > 0) ranges.push([start, start + count - 1])
    }
  }
  return ranges
}

/** Reads the staged added/changed ranges of every staged analysable source file. */
function stagedSourceRanges() {
  const ranges = {}
  for (const file of stagedFiles().filter((f) => SOURCE_FILE.test(f))) {
    const diff = git([
      '-c',
      'core.quotePath=false',
      'diff',
      '--cached',
      '--no-ext-diff',
      '--no-color',
      '--src-prefix=a/',
      '--dst-prefix=b/',
      '-U0',
      '--',
      file
    ])
    ranges[file] = parseHunkRanges(diff, file)
  }
  return ranges
}

/** Staged files that are newly added (git status A). */
function stagedNewFiles() {
  return new Set(git(['diff', '--cached', '--name-only', '-z', '--diff-filter=A']).split('\0').filter(Boolean))
}

function overlapsRanges(ranges, first, last) {
  return ranges.some(([from, to]) => first <= to && last >= from)
}

/** Keeps only issues located on added/changed lines of staged files, and file-level issues of newly added files. */
function filterNewCodeIssues(issues, ranges, { projectKey, newFiles = new Set() }) {
  return issues.filter((issue) => {
    const file = String(issue.component).replace(`${projectKey}:`, '')
    const fileRanges = ranges[file]
    if (!fileRanges) return false
    const first = issue.textRange?.startLine ?? issue.line
    const last = issue.textRange?.endLine ?? issue.line
    // a file-level issue (no line) is only new code when the whole file is new
    if (first === undefined) return newFiles.has(file)
    return overlapsRanges(fileRanges, first, last)
  })
}

async function api({ host, token }, pathname) {
  const response = await fetch(`${host}${pathname}`, {
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
    headers: { Authorization: `Basic ${Buffer.from(`${token}:`).toString('base64')}` }
  })
  if (!response.ok) {
    throw new Error(`Sonar API ${pathname} failed: ${response.status} ${response.statusText}`)
  }
  return response.json()
}

async function waitForAnalysis(server, reportTaskFile) {
  const info = Object.fromEntries(
    fs
      .readFileSync(reportTaskFile, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => l.split(/=(.*)/s).slice(0, 2))
  )
  for (let i = 0; i < 120; i++) {
    const { task } = await api(server, `/api/ce/task?id=${encodeURIComponent(info.ceTaskId)}`)
    if (task.status === 'SUCCESS') return
    if (task.status === 'FAILED' || task.status === 'CANCELED') {
      throw new Error(`Sonar background task ${task.status}: ${task.errorMessage ?? ''}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  throw new Error('Timed out waiting for the Sonar background task')
}

async function fetchIssues(server, projectKey, pullRequest) {
  const issues = []
  for (let page = 1; ; page++) {
    const query = new URLSearchParams({
      componentKeys: projectKey,
      pullRequest,
      resolved: 'false',
      organization: ORGANIZATION,
      ps: '500',
      p: String(page)
    })
    const data = await api(server, `/api/issues/search?${query}`)
    issues.push(...data.issues)
    if (page * 500 >= data.paging.total) return issues
  }
}

/**
 * Exports the staged blobs, so the scanner sees exactly what will be committed (not the working tree),
 * and copies the working-tree reports/ next to them. sonar-project.properties (tracked) points
 * sonar.testExecutionReportPaths and the coverage report into reports/, which is gitignored and
 * therefore absent from `git checkout-index`; without the copy the scanner cannot parse the test
 * execution report and fails for any commit. Only these reports are taken from the working tree,
 * the analysis still runs on the staged blobs alone.
 */
function exportIndex(dir) {
  git(['checkout-index', '-a', `--prefix=${dir}${path.sep}`])
  const reports = path.join(process.cwd(), 'reports')
  if (fs.existsSync(reports)) {
    fs.cpSync(reports, path.join(dir, 'reports'), { recursive: true })
  }
}

/** The pinned sonarqube-scanner (devDependency) is started with node directly, so no shell is involved on any platform. */
function runScanner(args, cwd, env) {
  const script = path.resolve(__dirname, '..', 'node_modules', 'sonarqube-scanner', 'bin', 'sonar-scanner.js')
  if (!fs.existsSync(script)) {
    throw new Error('sonarqube-scanner is not installed, run npm ci')
  }
  const scan = spawnSync(process.execPath, [script, ...args], { cwd, env, stdio: 'inherit' })
  if (scan.error) {
    throw new Error(`sonarqube-scanner could not be started: ${scan.error.message}`)
  }
  return scan
}

/** Where and as what the staged changes are analyzed. */
function analysisTarget(env) {
  return {
    projectKey: env.SONAR_PROJECT_KEY || DEFAULT_PROJECT_KEY,
    pullRequest: `precommit-${env.USER || env.USERNAME || 'local'}`,
    host: env.SONAR_HOST_URL || DEFAULT_HOST
  }
}

function scannerArgs({ projectKey, pullRequest, host }, inclusions, workDir) {
  const testInclusions = inclusions.filter((file) => TEST_FILE.test(file))
  return [
    `-Dsonar.projectKey=${projectKey}`,
    `-Dsonar.host.url=${host}`,
    `-Dsonar.organization=${ORGANIZATION}`,
    `-Dsonar.inclusions=${inclusions.join(',')}`,
    ...(testInclusions.length > 0 ? [`-Dsonar.test.inclusions=${testInclusions.join(',')}`] : []),
    '-Dsonar.scm.disabled=true',
    `-Dsonar.working.directory=${workDir}`,
    `-Dsonar.pullrequest.key=${pullRequest}`,
    `-Dsonar.pullrequest.branch=${pullRequest}`,
    '-Dsonar.pullrequest.base=main'
  ]
}

/** Runs `use` with a fresh temp directory and removes it afterwards, also on SIGINT and SIGTERM. */
async function withExportDir(use) {
  const exportDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonar-staged-'))
  const cleanup = () => fs.rmSync(exportDir, { recursive: true, force: true })
  const onSignal = (signal) => {
    cleanup()
    process.exit(128 + (os.constants.signals[signal] ?? 0))
  }
  process.once('SIGINT', onSignal)
  process.once('SIGTERM', onSignal)
  try {
    return await use(exportDir)
  } finally {
    process.removeListener('SIGINT', onSignal)
    process.removeListener('SIGTERM', onSignal)
    cleanup()
  }
}

/** Exports the staged files to `exportDir` and scans them; returns the report-task.txt of the scan. */
function scanStagedFiles(exportDir, { target, inclusions, env }) {
  exportIndex(exportDir)
  const workDir = path.join(exportDir, 'reports', '.scannerwork')
  console.log(`sonar:staged: analyzing ${inclusions.length} staged file(s)`)
  // the token is passed through the environment (SONAR_TOKEN), never on the command line
  const scan = runScanner(scannerArgs(target, inclusions, workDir), exportDir, env)
  if (scan.status !== 0) {
    throw new Error(`sonarqube-scanner failed (exit ${scan.status}${scan.signal ? `, signal ${scan.signal}` : ''})`)
  }
  return path.join(workDir, 'report-task.txt')
}

function printIssues(issues) {
  for (const issue of issues) {
    console.error(`${issue.component.split(':').pop()}:${issue.line ?? '?'} [${issue.rule}] ${issue.message}`)
  }
}

async function analyze(ranges, env) {
  const target = analysisTarget(env)
  const inclusions = Object.keys(ranges).filter((file) => ranges[file].length > 0)
  if (inclusions.length === 0) {
    console.log('sonar:staged: staged source files have no added or changed lines, nothing to analyze')
    return 0
  }
  return withExportDir(async (exportDir) => {
    const reportTaskFile = scanStagedFiles(exportDir, { target, inclusions, env })
    const server = { host: target.host, token: env.SONAR_TOKEN }
    await waitForAnalysis(server, reportTaskFile)
    const found = await fetchIssues(server, target.projectKey, target.pullRequest)
    const newCode = { projectKey: target.projectKey, newFiles: stagedNewFiles() }
    const issues = filterNewCodeIssues(found, ranges, newCode)
    printIssues(issues)
    return issues.length
  })
}

/** Entry point; returns the number of issues on new code. Throws when the gate cannot run. */
async function main(env = process.env, readRanges = stagedSourceRanges, log = console.log) {
  const ranges = readRanges()
  const files = Object.keys(ranges)
  if (files.length === 0) {
    log('sonar:staged: no staged source changes, nothing to analyze')
    return 0
  }
  if (!env.SONAR_TOKEN) {
    throw new Error(
      `sonar:staged needs SONAR_TOKEN (and optionally SONAR_HOST_URL, default ${DEFAULT_HOST}) to analyze: ${files.join(', ')}`
    )
  }
  const total = await analyze(ranges, env)
  if (total > 0) {
    throw new Error(`sonar:staged found ${total} issue(s) on new or changed lines`)
  }
  log('sonar:staged: no issues on new or changed lines')
  return 0
}

module.exports = {
  isSourceFile: (f) => SOURCE_FILE.test(f),
  isTestFile: (f) => TEST_FILE.test(f),
  parseHunkRanges,
  stagedSourceRanges,
  filterNewCodeIssues,
  main
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
