const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const { coverageScopeProblems, readScope, sonarList, GENERATED } = require('./coverage-scope.js')

const root = path.join(__dirname, '..')
const SPECS = 'src/**/*.spec.ts'

// A repository with one correct source and the given files.
function problemsWith(sources, changes = {}) {
  const contents = { 'src/app/app.ts': 'export const app = 1', 'pre_loaders/shared.ts': '', ...sources }
  const files = Object.keys(contents)
  return coverageScopeProblems({
    files,
    read: (file) => contents[file],
    measured: ['src/**/*.ts', 'loader.js'],
    notMeasured: [
      `${GENERATED}**/*`,
      SPECS,
      'src/**/*.fake.ts',
      'src/test-setup.ts',
      'src/environments/environment.ts'
    ],
    compiled: files,
    generated: [`${GENERATED}api.ts`],
    ...changes
  })
}

for (const comment of [
  '/* v8 ignore start */',
  '/* v8 ignore file -- @preserve */',
  '/* v8 ignore next */',
  '/* c8 ignore next 3 */',
  '// istanbul ignore else',
  '/* istanbul ignore file */',
  '/*\n node:coverage\n ignore next */',
  '/* node:coverage disable */'
]) {
  test(`given a source with ${JSON.stringify(comment)}, when checked, then it is reported`, () => {
    for (const file of ['src/app/a.ts', 'loader.js']) {
      assert.deepEqual(problemsWith({ [file]: `${comment}\nexport const a = 1` }), [
        `${file}: contains a coverage ignore comment`
      ])
    }
  })
}

test('given code that is not a .ts file, when checked, then it is reported', () => {
  for (const file of ['src/a.js', 'src/a.mjs', 'src/a.cjs', 'src/a.jsx', 'src/a.tsx', 'src/a.mts', 'src/a.cts']) {
    assert.deepEqual(problemsWith({ [file]: '' }), [`${file}: not measured, code in src/ has to be a .ts file`])
  }
})

test('given a source that imports test support, when checked, then it is reported', () => {
  const support = { 'src/app/logic.fake.ts': '', 'src/test-setup.ts': '' }
  const expected = ['src/app/a.ts: imports src/app/logic.fake.ts, which is test support and not measured']

  for (const code of [
    "import { a } from './logic.fake'",
    "import './logic.fake.js'",
    "import a from 'src/app/logic.fake'",
    "export * from './logic.fake'",
    "const a = () => import('./logic.fake')"
  ]) {
    assert.deepEqual(problemsWith({ ...support, 'src/app/a.ts': code }), expected, code)
  }
  assert.equal(problemsWith({ ...support, 'src/app/a.ts': "import '../test-setup'" }).length, 1)
})

test('given a source that imports code outside src, when checked, then it is reported', () => {
  for (const specifier of ['../../pre_loaders/shared', 'pre_loaders/shared']) {
    assert.deepEqual(problemsWith({ 'src/app/a.ts': `import '${specifier}'` }), [
      `src/app/a.ts: imports pre_loaders/shared.ts, which is outside src/ and not measured`
    ])
  }
})

test('given a file in the generated folder that the generator did not write, when checked, then it is reported', () => {
  assert.deepEqual(problemsWith({ [`${GENERATED}api.ts`]: '', [`${GENERATED}logic.ts`]: '' }), [
    `${GENERATED}logic.ts: not listed in ${GENERATED}.openapi-generator/FILES, so it is not generated`
  ])
})

test('given a source that tsconfig.spec.json leaves out, when checked, then it is reported', () => {
  assert.deepEqual(problemsWith({}, { compiled: [] }), ['src/app/app.ts: not included by tsconfig.spec.json'])
})

test('given no measured file, when checked, then that is reported', () => {
  assert.deepEqual(problemsWith({}, { files: ['README.md'] }), ['no measured file found'])
})

test('given specs, resources, packages and allowed imports, when checked, then nothing is reported', () => {
  const sources = {
    'src/app/a.spec.ts': "/* v8 ignore next */ import './a.fake'",
    'src/app/a.fake.ts': '',
    'src/app/a.html': '',
    [`${GENERATED}api.ts`]: '',
    'src/app/a.ts': "import '@angular/core'; import './app'; import 'src/app/app'; import './shared/generated/api'"
  }

  assert.deepEqual(problemsWith(sources), [])
})

test('given a missing Sonar list, when read, then it fails', () => {
  assert.throws(() => sonarList('sonar.sources=src', 'sonar.exclusions'), /sonar.exclusions is missing/)
})

test('given this repository, when checked, then the threshold is 100% and no code escapes it', async () => {
  const { coverage } = (await import('../vitest.config.mts')).default.test

  assert.equal(coverage.enabled, true)
  assert.deepEqual(coverage.thresholds, { statements: 100, branches: 100, functions: 100, lines: 100 })
  assert.deepEqual(coverageScopeProblems(readScope(root, coverage)), [])
})

test('given this repository, when compared, then Vitest and Sonar leave out the same files', async () => {
  const { coverage } = (await import('../vitest.config.mts')).default.test
  const properties = fs.readFileSync(path.join(root, 'sonar-project.properties'), 'utf8')

  // Sonar knows the specs as tests (sonar.test.inclusions), so they are not in its list.
  assert.deepEqual([SPECS, ...sonarList(properties, 'sonar.coverage.exclusions')].sort(), [...coverage.exclude].sort())
  assert.deepEqual(sonarList(properties, 'sonar.exclusions'), [`${GENERATED}**/*`])
})

// The shared Sonar workflows override the lists of sonar-project.properties with these inputs.
for (const workflow of ['build.yml', 'sonar-pr.yml']) {
  test(`given ${workflow}, when compared, then it passes the lists of sonar-project.properties`, () => {
    const inputs = fs.readFileSync(path.join(root, '.github/workflows', workflow), 'utf8')
    const properties = fs.readFileSync(path.join(root, 'sonar-project.properties'), 'utf8')
    const input = (name) => inputs.match(new RegExp(`^ +${name}: '(.+)'$`, 'm'))?.[1].split(',')

    assert.deepEqual(input('sonarExclusions'), sonarList(properties, 'sonar.exclusions'))
    assert.deepEqual(input('sonarCoverageExclusions'), sonarList(properties, 'sonar.coverage.exclusions'))
  })
}
