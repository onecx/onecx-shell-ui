const assert = require('node:assert/strict')
const { test } = require('node:test')
const { mutationFiles } = require('./mutation-files.js')

const sources = [
  'src/app/a/thing.service.ts',
  'src/scope-polyfill/utils.ts',
  'src/app/shared/generated/api.ts',
  'src/app/a/thing.harness.ts',
  'src/main.ts'
]
const exists = (file) => sources.includes(file)

test('given a changed source, when listing, then it is mutated', () => {
  assert.deepEqual(mutationFiles(['src/app/a/thing.service.ts'], exists), ['src/app/a/thing.service.ts'])
})

test('given a changed spec and its changed source, when listing, then the source is listed once', () => {
  const changed = ['src/app/a/thing.service.spec.ts', 'src/app/a/thing.service.ts']

  assert.deepEqual(mutationFiles(changed, exists), ['src/app/a/thing.service.ts'])
})

test('given a changed spec for one aspect, when listing, then the source it tests is mutated', () => {
  assert.deepEqual(mutationFiles(['src/app/a/thing.service.errors.spec.ts'], exists), ['src/app/a/thing.service.ts'])
})

test('given a changed scope polyfill spec, when listing, then the polyfill source is mutated', () => {
  assert.deepEqual(mutationFiles(['src/app/scope-polyfill/utils-dom.spec.ts'], exists), ['src/scope-polyfill/utils.ts'])
})

test('given a spec without a tested source, when listing, then nothing is listed', () => {
  assert.deepEqual(mutationFiles(['src/app/a/other.spec.ts'], exists), [])
})

test('given files that are not mutated, when listing, then nothing is listed', () => {
  const changed = ['src/app/shared/generated/api.ts', 'src/app/a/thing.harness.ts', 'src/main.ts', 'README.md']

  assert.deepEqual(mutationFiles(changed, exists), [])
})

test('given a deleted source, when listing, then it is not listed', () => {
  assert.deepEqual(mutationFiles(['src/app/a/removed.ts'], exists), [])
})
