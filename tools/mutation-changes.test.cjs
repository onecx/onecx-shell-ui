const assert = require('node:assert/strict')
const { test } = require('node:test')
const { parseChanges, parseLines } = require('./mutation-changes.js')

test('given added, modified, deleted and renamed files, when parsing, then each has its paths', () => {
  const output = ['A', 'new.ts', 'M', 'same.ts', 'D', 'gone.ts', 'R087', 'old.ts', 'moved.ts', ''].join('\0')

  assert.deepEqual(parseChanges(output), [
    { before: undefined, after: 'new.ts' },
    { before: 'same.ts', after: 'same.ts' },
    { before: 'gone.ts', after: undefined },
    { before: 'old.ts', after: 'moved.ts' }
  ])
})

test('given no change, when parsing, then there are no files', () => {
  assert.deepEqual(parseChanges(''), [])
})

test('given replaced lines, when asking for a range, then only ranges with a new line are touched', () => {
  const lines = parseLines('@@ -10,2 +10,3 @@ context\n-a\n-b\n+a\n+b\n+c\n')

  assert.equal(lines.touches(9, 9), false)
  assert.equal(lines.touches(5, 10), true)
  assert.equal(lines.touches(12, 20), true)
  assert.equal(lines.touches(13, 13), false)
})

test('given removed lines only, when asking for the lines around them, then none is touched', () => {
  assert.equal(parseLines('@@ -5,2 +4,0 @@\n-a\n-b\n').touches(1, 100), false)
})

test('given changes above a line, when asking where it was, then all of them are counted', () => {
  const lines = parseLines('@@ -2 +2,3 @@\n-a\n+a\n+b\n+c\n@@ -10,2 +11,0 @@\n-x\n-y\n')

  assert.equal(lines.before(1), 1)
  assert.equal(lines.before(5), 3)
  assert.equal(lines.before(11), 9)
  assert.equal(lines.before(12), 12)
})
