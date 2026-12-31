const assert = require('node:assert/strict')
const { test } = require('node:test')

const load = () => import('../.claude/skills/verification/shell-mock/known-console-errors.mjs')
const failedRequest = (url) => ({
  text: () => 'Failed to load resource: the server responded with a status of 404 (Not Found)',
  location: () => ({ url })
})

test('given the missing stylesheet of the released app, when checking, then it is known', async () => {
  const { consoleLine, knownReason } = await load()

  assert.ok(knownReason(consoleLine(failedRequest('http://localhost:5055/apps/ng18/styles.css'))))
})

test('given another missing file, when checking, then it is unexpected and shows its URL', async () => {
  const { consoleLine, knownReason } = await load()
  const line = consoleLine(failedRequest('http://localhost:5055/apps/ng21/styles.css'))

  assert.match(line, /ng21\/styles\.css/)
  assert.equal(knownReason(line), undefined)
})

test('given a marker for changed lines, when checking, then it is known', async () => {
  const { knownReason } = await load()

  assert.ok(knownReason('VERIFY src/app/app.module.ts #1'))
})

test('given any other error, when checking, then it is unexpected', async () => {
  const { knownReason } = await load()

  assert.equal(knownReason('ERROR TypeError: x is not a function'), undefined)
  assert.equal(knownReason('ERROR Error: failed after VERIFY src/a.ts #1'), undefined)
})
