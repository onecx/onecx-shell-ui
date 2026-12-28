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

test('given the open bug of the Angular 22 pre-loader, when checking, then the reason names its issue', async () => {
  const { knownReason } = await load()
  const at = (loader) =>
    `ERROR TypeError: this.document.createOnecxElement is not a function\n    at x.use (http://localhost:5055/pre_loaders/${loader}/3.js:1:519)`

  assert.match(knownReason(at('onecx-angular-22-loader')), /internal-tasks#2019/)
  assert.equal(knownReason(at('onecx-angular-21-loader')), undefined)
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
