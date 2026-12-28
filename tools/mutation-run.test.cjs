const assert = require('node:assert/strict')
const { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { test } = require('node:test')
const { COVERED_SOURCE, mutateFiles, mutatePlaces } = require('./mutation-run.js')

const covered = { mutants: [{ status: 'Killed', coveredBy: ['1'] }] }
const report = (...files) => ({
  config: { mutate: [...files, COVERED_SOURCE] },
  files: { ...Object.fromEntries(files.map((file) => [file, { mutants: [] }])), [COVERED_SOURCE]: covered }
})
const write = (content) =>
  `require('node:fs').writeFileSync('reports/mutation/mutation.json', '${JSON.stringify(content)}')`

// A directory with a stand-in for Stryker that runs the given code.
function project(context, code) {
  const directory = mkdtempSync(join(tmpdir(), 'mutation-run-'))
  context.after(() => rmSync(directory, { recursive: true }))
  mkdirSync(join(directory, 'node_modules/@stryker-mutator/core/bin'), { recursive: true })
  mkdirSync(join(directory, 'reports/mutation'), { recursive: true })
  writeFileSync(join(directory, 'node_modules/@stryker-mutator/core/bin/stryker.js'), code)
  return directory
}

test('given a report about the files, when running, then it is returned without the added source', (context) => {
  const directory = project(context, write(report('a.ts', 'b.ts')))

  assert.deepEqual(Object.keys(mutateFiles(directory, ['a.ts', 'b.ts']).files), ['a.ts', 'b.ts'])
})

test('given the added source itself, when running, then its mutants are kept', (context) => {
  const directory = project(context, write(report()))

  assert.deepEqual(mutateFiles(directory, [COVERED_SOURCE]).files, { [COVERED_SOURCE]: covered })
})

test('given a crash after the report, when running, then it fails', (context) => {
  const directory = project(context, `${write(report('a.ts'))}; process.exit(1)`)

  assert.throws(() => mutateFiles(directory, ['a.ts']), /Stryker failed for a\.ts/)
})

test('given only the report of an earlier run, when running, then it fails', (context) => {
  const directory = project(context, '')
  writeFileSync(join(directory, 'reports/mutation/mutation.json'), JSON.stringify(report('a.ts')))

  assert.throws(() => mutateFiles(directory, ['a.ts']), /ENOENT/)
})

test('given a report about other files, when running, then it fails', (context) => {
  const directory = project(context, write(report('b.ts')))

  assert.throws(() => mutateFiles(directory, ['a.ts']), /is about b\.ts/)
})

test('given a report without coverage data, when running, then it fails', (context) => {
  const uncovered = { mutants: [{ status: 'Timeout' }] }
  const directory = project(context, write({ ...report('a.ts'), files: { [COVERED_SOURCE]: uncovered } }))

  assert.throws(() => mutateFiles(directory, ['a.ts']), /no spec covers/)
})

test('given places in a file, when running, then the report is about the file and the report before is kept', (context) => {
  const places = ['a.ts:1:0-1:5', 'a.ts:2:0-2:5']
  const { files } = report('a.ts')
  const directory = project(context, write({ config: { mutate: [...places, COVERED_SOURCE] }, files }))
  writeFileSync(join(directory, 'reports/mutation/mutation.html'), '')

  assert.deepEqual(Object.keys(mutatePlaces(directory, places).files), ['a.ts'])
  assert.equal(existsSync(join(directory, 'reports/mutation-first-run/mutation.html')), true)
})

test('given files or places, when running, then static mutants are ignored only for files', (context) => {
  const fails = `if (process.argv.includes('--ignoreStatic')) process.exit(1); ${write(report('a.ts'))}`
  const directory = project(context, fails)

  assert.throws(() => mutateFiles(directory, ['a.ts']), /Stryker failed/)
  assert.doesNotThrow(() => mutatePlaces(directory, ['a.ts']))
})
