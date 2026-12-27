const assert = require('node:assert/strict')
const { test } = require('node:test')
const { parseLines } = require('./mutation-changes.js')
const { check } = require('./mutation-gate.js')

const FILE = 'src/app/a.ts'
const SOURCE = ['first()', 'second()', 'third()', 'fourth()'].join('\n')

const mutant = (status, line, extra = {}) => ({
  status,
  mutatorName: 'BlockStatement',
  replacement: '{}',
  location: { start: { line, column: 1 }, end: { line, column: 7 } },
  ...extra
})
const report = (...mutants) => ({ files: { [FILE]: { source: SOURCE, mutants } } })
const unexpectedBaseRun = () => assert.fail('the merge base must not be mutated')

const options = (overrides) => ({
  plan: { sources: [{ file: FILE, before: FILE, testsChanged: false }], unmatched: [] },
  entries: [],
  // Line 2 is new, so lines 3 and 4 were lines 2 and 3.
  linesOf: () => parseLines('@@ -1,0 +2 @@\n+second()\n'),
  mutateBase: unexpectedBaseRun,
  ...overrides
})
const changedTests = { plan: { sources: [{ file: FILE, before: FILE, testsChanged: true }], unmatched: [] } }

test('given an undetected mutant on a new line, when checking, then it fails and names the mutant', () => {
  for (const status of ['Survived', 'NoCoverage']) {
    const { failed, text } = check(options({ mutate: () => report(mutant(status, 2)) }))

    assert.equal(failed, true)
    assert.ok(text.includes(`${status}: ${FILE}:2 BlockStatement: \`second()\` became \`{}()\``))
  }
})

test('given detected mutants on a new line, when checking, then it passes', () => {
  assert.equal(check(options({ mutate: () => report(mutant('Killed', 2), mutant('Timeout', 2)) })).failed, false)
})

test('given an old undetected mutant and unchanged tests, when checking, then it is listed but passes', () => {
  const { failed, text } = check(options({ mutate: () => report(mutant('Survived', 3)) }))

  assert.equal(failed, false)
  assert.match(text, /- Survived: src\/app\/a\.ts:3/)
})

test('given changed tests and a mutant the merge base misses too, when checking, then it passes', () => {
  const mutate = () => report(mutant('NoCoverage', 3))
  const mutateBase = () => report(mutant('Survived', 2))

  assert.equal(check(options({ ...changedTests, mutate, mutateBase })).failed, false)
})

test('given changed tests and a mutant the merge base detects, when checking, then it fails', () => {
  const mutate = () => report(mutant('Survived', 3), mutant('Survived', 4))
  const mutateBase = () => report(mutant('Killed', 2), mutant('Survived', 3))

  const { failed, text } = check(options({ ...changedTests, mutate, mutateBase }))

  assert.equal(failed, true)
  assert.match(text, /noticed these mutants before.*\n\n- Survived: src\/app\/a\.ts:3 .*\n\n/)
})

test('given changed tests that detect everything, when checking, then the merge base is not mutated', () => {
  assert.equal(check(options({ ...changedTests, mutate: () => report(mutant('Killed', 3)) })).failed, false)
})

test('given a mutant hidden by a comment, when checking, then it fails on any line', () => {
  const hidden = mutant('Ignored', 3, { statusReason: 'Ignored because of a comment' })

  assert.equal(check(options({ mutate: () => report(hidden) })).failed, true)
})

test('given static mutants on a new line, when checking, then it passes and counts them', () => {
  const ignored = mutant('Ignored', 2, { statusReason: 'Static mutant (and "ignoreStatic" was enabled)' })
  const { failed, text } = check(options({ mutate: () => report(ignored) }))

  assert.equal(failed, false)
  assert.match(text, /Static mutants ignored: 1/)
})

test('given an accepted mutant and an outdated entry, when checking, then it passes and reports the entry', () => {
  const accepted = { file: FILE, mutator: 'BlockStatement', original: 'second()', mutated: '{}()', reason: 'x' }
  const entries = [accepted, { ...accepted, original: 'removed()' }]
  const { failed, text } = check(options({ entries, mutate: () => report(mutant('Survived', 2)) }))

  assert.equal(failed, false)
  assert.match(text, /match no undetected mutant.*\n\n- src\/app\/a\.ts BlockStatement: `removed\(\)` became/)
})

test('given nothing to mutate, when checking, then it passes without a run and names unchecked tests', () => {
  const plan = { sources: [], unmatched: ['src/app/b.spec.ts'] }
  const { failed, text } = check(options({ plan, mutate: () => assert.fail('must not run') }))

  assert.equal(failed, false)
  assert.match(text, /not checked:\n\n- src\/app\/b\.spec\.ts/)
})

test('given a mutant that spans lines, when checking, then the whole lines are shown before and after', () => {
  const location = { start: { line: 1, column: 6 }, end: { line: 2, column: 9 } }
  const { text } = check(options({ mutate: () => report(mutant('Survived', 1, { location })) }))

  assert.ok(text.includes('`first() second()` became `first{}`'))
})
