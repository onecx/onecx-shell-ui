const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { test } = require('node:test')
const { browserCheckNeeded } = require('./browser-check-needed.js')

test('given only documentation, when deciding, then no browser check is needed', () => {
  assert.equal(browserCheckNeeded(['README.md', '.claude/skills/verification/SKILL.md', 'docs/antora.yml']), false)
})

test('given documentation and a source, when deciding, then the browser check is needed', () => {
  assert.equal(browserCheckNeeded(['README.md', 'src/main.ts']), true)
})

test('given a source whose path only looks like documentation, when deciding, then the browser check is needed', () => {
  assert.equal(browserCheckNeeded(['src/docs/page.ts']), true)
  assert.equal(browserCheckNeeded(['src/readme.md.ts']), true)
  assert.equal(browserCheckNeeded(['docs/x.ts']), true)
  assert.equal(browserCheckNeeded(['src/assets/a.md']), true)
})

test('given no changed file, when deciding, then the browser check is needed', () => {
  assert.equal(browserCheckNeeded([]), true)
})

// A commit hook sets GIT_DIR and GIT_INDEX_FILE, which would point git at the real repository.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))

test('given a source moved into the documentation, when running the script, then it prints true', (t) => {
  const repository = mkdtempSync(join(tmpdir(), 'browser-check-needed-'))
  t.after(() => rmSync(repository, { recursive: true, force: true }))
  const run = (command, ...args) => execFileSync(command, args, { cwd: repository, env, encoding: 'utf8' }).trim()
  const git = (...args) => run('git', '-c', 'user.name=test', '-c', 'user.email=test@example.org', ...args)
  git('init', '--quiet')
  mkdirSync(join(repository, 'src'))
  mkdirSync(join(repository, 'docs'))
  writeFileSync(join(repository, 'src/a.ts'), 'export const a = 1\n')
  git('add', '.')
  git('commit', '--quiet', '-m', 'base')
  const base = git('rev-parse', 'HEAD')
  git('mv', 'src/a.ts', 'docs/a.adoc')
  git('commit', '--quiet', '-m', 'move')

  const printed = run(process.execPath, join(__dirname, 'browser-check-needed.js'), base)

  assert.equal(printed, 'true')
})
