const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const {
  isSourceFile,
  isTestFile,
  parseHunkRanges,
  stagedSourceRanges,
  filterNewCodeIssues,
  main
} = require('./sonar-staged.js')

const header = (name) => `diff --git a/${name} b/${name}\nindex 1..2 100644\n--- a/${name}\n+++ b/${name}\n`
const silent = () => undefined

function rangesInRepo(files) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'sonar-staged-test-'))
  const cwd = process.cwd()
  try {
    const git = (...args) => execFileSync('git', args, { cwd: repo })
    git('init', '-q')
    git('config', 'diff.noprefix', 'true')
    fs.mkdirSync(path.join(repo, 'src'))
    for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(repo, name), content)
    git('add', '.')
    process.chdir(repo)
    return stagedSourceRanges()
  } finally {
    process.chdir(cwd)
    fs.rmSync(repo, { recursive: true, force: true })
  }
}

test('given hunks adding and deleting lines, when parsed, then only added ranges are returned', () => {
  const diff = header('src/a.ts') + '@@ -3,2 +3,3 @@\n@@ -10 +11 @@\n@@ -20,2 +22,0 @@\n'

  const ranges = parseHunkRanges(diff, 'src/a.ts')

  assert.deepEqual(ranges, [
    [3, 5],
    [11, 11]
  ])
})

test('given the diff of a new file, when parsed, then its whole range is returned', () => {
  const diff =
    'diff --git a/src/n.ts b/src/n.ts\nnew file mode 100644\n--- /dev/null\n+++ b/src/n.ts\n@@ -0,0 +1,4 @@\n'

  assert.deepEqual(parseHunkRanges(diff, 'src/n.ts'), [[1, 4]])
})

test('given path headers with trailing tabs, when parsed, then the ranges are returned', () => {
  const diff = 'diff --git a/src/a b.ts b/src/a b.ts\n--- a/src/a b.ts\t\n+++ b/src/a b.ts\t\n@@ -1 +1 @@\n'

  assert.deepEqual(parseHunkRanges(diff, 'src/a b.ts'), [[1, 1]])
})

test('given quoted path headers, when parsed, then the ranges are returned', () => {
  const diff =
    'diff --git "a/src/\\303\\244.ts" "b/src/\\303\\244.ts"\n--- "a/src/\\303\\244.ts"\n+++ "b/src/\\303\\244.ts"\n@@ -2 +2,2 @@\n'

  assert.deepEqual(parseHunkRanges(diff, 'src/ä.ts'), [[2, 3]])
})

test('given path headers without prefixes, when parsed, then the ranges are returned', () => {
  const diff = 'diff --git src/a.ts src/a.ts\n--- src/a.ts\n+++ src/a.ts\n@@ -5 +5 @@\n'

  assert.deepEqual(parseHunkRanges(diff, 'src/a.ts'), [[5, 5]])
})

test('given a mode-only change, when parsed, then there are no ranges', () => {
  const diff = 'diff --git a/src/a.ts b/src/a.ts\nold mode 100644\nnew mode 100755\n'

  assert.deepEqual(parseHunkRanges(diff, 'src/a.ts'), [])
})

test('given output without a diff header, when parsed, then it throws', () => {
  assert.throws(() => parseHunkRanges('', 'src/a.ts'), /cannot parse the staged diff of src\/a\.ts/)
})

test('given an issue on a changed line, when filtered, then it is kept', () => {
  const issues = [{ component: 'k:src/a.ts', line: 4 }]

  const kept = filterNewCodeIssues(issues, { 'src/a.ts': [[3, 5]] }, { projectKey: 'k' })

  assert.deepEqual(kept, issues)
})

test('given an issue whose text range reaches a changed line, when filtered, then it is kept', () => {
  const issues = [{ component: 'k:src/a.ts', textRange: { startLine: 1, endLine: 3 } }]

  const kept = filterNewCodeIssues(issues, { 'src/a.ts': [[3, 5]] }, { projectKey: 'k' })

  assert.deepEqual(kept, issues)
})

test('given an issue on an unchanged line, when filtered, then it is dropped', () => {
  const issues = [{ component: 'k:src/a.ts', line: 9 }]

  assert.deepEqual(filterNewCodeIssues(issues, { 'src/a.ts': [[3, 5]] }, { projectKey: 'k' }), [])
})

test('given an issue in a file that is not staged, when filtered, then it is dropped', () => {
  const issues = [{ component: 'k:src/b.ts', line: 4 }]

  assert.deepEqual(filterNewCodeIssues(issues, { 'src/a.ts': [[3, 5]] }, { projectKey: 'k' }), [])
})

test('given a file-level issue on a newly added file, when filtered, then it is kept', () => {
  const issues = [{ component: 'k:src/new.ts' }]
  const options = { projectKey: 'k', newFiles: new Set(['src/new.ts']) }

  assert.deepEqual(filterNewCodeIssues(issues, { 'src/new.ts': [[1, 9]] }, options), issues)
})

test('given a file-level issue on an existing file, when filtered, then it is dropped', () => {
  const issues = [{ component: 'k:src/old.ts' }]

  assert.deepEqual(filterNewCodeIssues(issues, { 'src/old.ts': [[1, 1]] }, { projectKey: 'k' }), [])
})

test('given staged source and no SONAR_TOKEN, when main runs, then it rejects', async () => {
  const readRanges = () => ({ 'src/a.ts': [[1, 1]] })

  await assert.rejects(main({}, readRanges, silent), /needs SONAR_TOKEN/)
})

test('given nothing staged, when main runs, then it returns 0', async () => {
  const readRanges = () => ({})

  assert.equal(await main({}, readRanges, silent), 0)
})

test('given odd file names and diff.noprefix, when staged ranges are read, then source files are listed by name', () => {
  const ranges = rangesInRepo({ 'src/a b ä.ts': 'one\n', 'README.md': 'doc\n' })

  assert.deepEqual(ranges, { 'src/a b ä.ts': [[1, 1]] })
})

test('given a spec under src/app, when classified, then it is a source file', () => {
  assert.equal(isSourceFile('src/app/a.spec.ts'), true)
})

test('given a spec in src, when classified, then it is a test file', () => {
  assert.equal(isTestFile('src/app/a.spec.ts'), true)
  assert.equal(isTestFile('src/scope-polyfill/a.spec.ts'), true)
})

test('given a source under src/app, when classified, then it is not a test file', () => {
  assert.equal(isTestFile('src/app/a.ts'), false)
})

test('given a spec outside src, when classified, then it is not a test file', () => {
  assert.equal(isTestFile('pre_loaders/a.spec.ts'), false)
})

test('given a file outside src, when classified, then it is not a source file', () => {
  assert.equal(isSourceFile('README.md'), false)
})
