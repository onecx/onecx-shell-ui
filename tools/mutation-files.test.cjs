const assert = require('node:assert/strict')
const { test } = require('node:test')
const { mutationPlan, namesStryker } = require('./mutation-files.js')

const sources = [
  'src/app/a/thing.service.ts',
  'src/scope-polyfill/utils.ts',
  'src/app/shared/generated/api.ts',
  'src/app/a/types.d.ts',
  'src/app/a/page.component.ts',
  'src/app/a/focus.service.ts',
  'src/app/a/legacy-style.utils.ts',
  'src/lib/x.ts',
  'src/main.ts',
  'src/bootstrap.ts',
  'src/test-setup.ts'
]
const exists = (file) => sources.includes(file)

const modified = (file) => ({ before: file, after: file })
const plan = (...changes) => mutationPlan(changes, exists)
const files = (...changed) => plan(...changed.map(modified)).sources.map(({ file }) => file)

test('given a changed source, when planning, then it is mutated without a comparison', () => {
  const thing = 'src/app/a/thing.service.ts'

  assert.deepEqual(plan(modified(thing)).sources, [{ file: thing, before: thing, testsChanged: false }])
})

test('given a changed spec and its changed source, when planning, then the source is listed once and compared', () => {
  const thing = 'src/app/a/thing.service.ts'

  assert.deepEqual(plan(modified('src/app/a/thing.service.spec.ts'), modified(thing)).sources, [
    { file: thing, before: thing, testsChanged: true }
  ])
})

test('given a changed spec for one aspect, when planning, then the source it tests is mutated', () => {
  assert.deepEqual(files('src/app/a/thing.service.errors.spec.ts'), ['src/app/a/thing.service.ts'])
})

test('given a changed scope polyfill spec, when planning, then the polyfill source is mutated', () => {
  assert.deepEqual(files('src/app/scope-polyfill/utils-dom.spec.ts'), ['src/scope-polyfill/utils.ts'])
})

test('given a source in any directory under src, when it or its spec changes, then it is mutated', () => {
  assert.deepEqual(files('src/lib/x.ts'), ['src/lib/x.ts'])
  assert.deepEqual(files('src/app/lib/x.spec.ts'), ['src/lib/x.ts'])
})

test('given a changed file with a name of Stryker, when looking for them, then only files under src are listed', () => {
  const contents = {
    'src/app/a/focus.spec.ts': 'if (globalThis.__stryker__) fail()',
    'src/app/a/focus.service.ts': 'const industryCovered = true',
    'tools/a.js': '__stryker__'
  }
  const changes = [...Object.keys(contents).map(modified), { before: 'src/app/a/removed.ts' }]

  assert.deepEqual(
    namesStryker(changes, (file) => contents[file]),
    ['src/app/a/focus.spec.ts']
  )
})

test('given changed test helpers, when planning, then the source they help to test is mutated', () => {
  for (const kind of ['harness', 'fixtures', 'fake']) {
    assert.deepEqual(files(`src/app/a/thing.${kind}.ts`), ['src/app/a/thing.service.ts'])
  }
})

test('given a spec without a source of its name, when planning, then it is reported as unmatched', () => {
  const spec = 'src/app/a/other.spec.ts'

  assert.deepEqual(plan(modified(spec)), { sources: [], unmatched: [spec], notMutated: [] })
})

test('given files that are neither sources nor tests, when planning, then nothing is mutated', () => {
  const generated = ['src/app/shared/generated/api.ts', 'src/app/a/types.d.ts']

  assert.deepEqual(files(...generated, 'src/main.ts', 'src/bootstrap.ts', 'src/test-setup.ts', 'README.md'), [])
})

test('given a source whose name Stryker would misread, when planning, then it is refused', () => {
  assert.throws(() => files('src/app/a/a,b.ts'), /Rename src\/app\/a\/a,b\.ts/)
})

test('given a deleted source, when planning, then it is not mutated', () => {
  assert.deepEqual(plan({ before: 'src/app/a/removed.ts' }).sources, [])
})

test('given a deleted spec, when planning, then its source is mutated and compared', () => {
  assert.deepEqual(plan({ before: 'src/app/a/focus.spec.ts' }).sources, [
    { file: 'src/app/a/focus.service.ts', before: 'src/app/a/focus.service.ts', testsChanged: true }
  ])
})

test('given a new spec, when planning, then its source is mutated without a comparison', () => {
  assert.deepEqual(plan({ after: 'src/app/a/focus.spec.ts' }).sources, [
    { file: 'src/app/a/focus.service.ts', before: 'src/app/a/focus.service.ts', testsChanged: false }
  ])
})

test('given a moved source and its deleted spec, when planning, then the source is compared with its old path', () => {
  const changes = [
    { before: 'src/app/old/focus.service.ts', after: 'src/app/a/focus.service.ts' },
    { before: 'src/app/old/focus.service.spec.ts' }
  ]

  assert.deepEqual(plan(...changes).sources, [
    { file: 'src/app/a/focus.service.ts', before: 'src/app/old/focus.service.ts', testsChanged: true }
  ])
})

test('given a test helper that became a source, when planning, then all of it is new', () => {
  const change = { before: 'src/app/a/focus.fake.ts', after: 'src/app/a/focus.service.ts' }

  assert.equal(plan(change).sources[0].before, undefined)
})

test('given a spec for one part of a component or utility, when planning, then that is mutated', () => {
  assert.deepEqual(files('src/app/a/page-favicon.component.spec.ts'), ['src/app/a/page.component.ts'])
  assert.deepEqual(files('src/app/a/legacy-style.selectors.spec.ts'), ['src/app/a/legacy-style.utils.ts'])
})

test('given a new source that fits a changed spec better, when planning, then the former source is compared too', () => {
  const [polyfill, update] = ['src/scope-polyfill/polyfill.ts', 'src/scope-polyfill/polyfill.update.ts']
  const changes = [{ after: update }, modified('src/app/scope-polyfill/polyfill.update.spec.ts')]

  assert.deepEqual(mutationPlan(changes, (file) => [polyfill, update].includes(file)).sources, [
    { file: polyfill, before: polyfill, testsChanged: true },
    { file: update, before: undefined, testsChanged: true }
  ])
})

test('given changed files that are neither mutated nor tests, when planning, then those under src are listed', () => {
  const template = 'src/app/a/page.component.html'
  const changes = [
    modified(template),
    { before: 'src/main.ts' },
    modified('README.md'),
    modified('src/app/a/focus.spec.ts')
  ]

  assert.deepEqual(plan(...changes).notMutated, [template, 'src/main.ts'])
})

test('given a changed spec without a source and a new source, when planning, then the spec is unmatched', () => {
  const spec = 'src/app/a/zzz.spec.ts'

  assert.deepEqual(plan({ after: 'src/app/a/focus.service.ts' }, modified(spec)).unmatched, [spec])
})
