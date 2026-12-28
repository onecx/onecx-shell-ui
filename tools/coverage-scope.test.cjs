const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const ts = require('typescript')
const { coverageScopeProblems, readReport, sonarList, GENERATED } = require('./coverage-scope.js')

const root = path.join(__dirname, '..')
const SPECS = 'src/**/*.spec.ts'

// A repository with one correct source and the given files.
function problemsWith(sources, changes = {}) {
  const contents = { 'src/app/app.ts': 'export const app = 1', 'scripts/shared.ts': '', ...sources }
  const files = Object.keys(contents)
  return coverageScopeProblems({
    root: '/repo',
    files,
    read: (file) => contents[file],
    compilerOptions: () => ({
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      pathsBasePath: '/repo',
      paths: { 'src/*': ['./src/*'], '@scripts/*': ['./scripts/*'] }
    }),
    measured: ['src/**/*.ts', 'loader.js'],
    notMeasured: [`${GENERATED}**/*`, SPECS, 'src/**/*.fake.ts', 'src/test-setup.ts'],
    reported: files,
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
    assert.deepEqual(problemsWith({ [file]: '' }), [`${file}: not measured, code has to be a .ts file`])
  }
})

test('given a new file of a pre-loader that no pattern matches, when checked, then it is reported', () => {
  assert.deepEqual(problemsWith({ 'pre_loaders/angular-23/src/main.ts': '' }), [
    'pre_loaders/angular-23/src/main.ts: not matched by measured in vitest.config.mts'
  ])
})

test('given a source that imports code that is not measured, when checked, then it is reported', () => {
  const support = { 'src/app/logic.fake.ts': '', 'src/test-setup.ts': '', 'src/legacy.js': '' }
  const problems = (code) =>
    problemsWith({ ...support, 'src/app/a.ts': code }).filter((problem) => problem.startsWith('src/app/a.ts'))

  for (const [code, imported] of [
    ["import { a } from './logic.fake'", 'src/app/logic.fake.ts'],
    ["import './logic.fake.js'", 'src/app/logic.fake.ts'],
    ["import a from 'src/app/logic.fake'", 'src/app/logic.fake.ts'],
    ["export * from './logic.fake'", 'src/app/logic.fake.ts'],
    ["const a = () => import('./logic.fake')", 'src/app/logic.fake.ts'],
    ["import '../test-setup'", 'src/test-setup.ts'],
    ["import '../legacy'", 'src/legacy.js'],
    ["import '../../scripts/shared'", 'scripts/shared.ts'],
    ["import '@scripts/shared'", 'scripts/shared.ts']
  ]) {
    assert.deepEqual(problems(code), [`src/app/a.ts: imports ${imported}, which is not measured`], code)
  }
})

test('given a file in the generated folder that the generator did not write, when checked, then it is reported', () => {
  assert.deepEqual(problemsWith({ [`${GENERATED}api.ts`]: '', [`${GENERATED}logic.ts`]: '' }), [
    `${GENERATED}logic.ts: not listed in ${GENERATED}.openapi-generator/FILES`
  ])
})

test('given a source that Vitest skipped, when checked, then it is reported', () => {
  assert.deepEqual(problemsWith({ 'src/app/invite.config.ts': '' }, { reported: ['src/app/app.ts'] }), [
    'src/app/invite.config.ts: missing in the coverage report, Vitest did not count it'
  ])
})

test('given no measured file, when checked, then that is reported', () => {
  assert.deepEqual(problemsWith({}, { files: ['README.md'] }), ['no measured file found'])
})

test('given specs, resources, packages and allowed imports, when checked, then nothing is reported', () => {
  const sources = {
    'package.json': '{}',
    'src/app/a.spec.ts': "/* v8 ignore next */ import './a.fake'",
    'src/app/a.fake.ts': '',
    'src/app/a.html': '',
    [`${GENERATED}api.ts`]: '',
    'src/app/a.ts': [
      "import '@angular/core'",
      "import 'src/app/app'",
      "import './shared/generated/api'",
      "import '../../package.json'"
    ].join('\n')
  }

  assert.deepEqual(problemsWith(sources), [])
})

test('given no coverage report, when the check runs, then it fails and names the command to run', () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'coverage-scope-'))

  assert.throws(() => readReport(empty), /reports\/coverage\/coverage-final\.json is missing: run `npm run test:ci`/)
  fs.rmdirSync(empty)
})

test('given a missing Sonar list, when read, then it fails', () => {
  assert.throws(() => sonarList('sonar.sources=src', 'sonar.exclusions'), /sonar.exclusions is missing/)
})

test('given this repository, when checked, then the threshold is 100%', async () => {
  const { coverage } = (await import('../vitest.config.mts')).default.test

  assert.equal(coverage.enabled, true)
  assert.deepEqual(coverage.thresholds, { statements: 100, branches: 100, functions: 100, lines: 100 })
})

test('given this repository, when compared, then Vitest and Sonar leave out the same files and nothing else', async () => {
  const { coverage } = (await import('../vitest.config.mts')).default.test
  const properties = fs.readFileSync(path.join(root, 'sonar-project.properties'), 'utf8')

  // Sonar knows the specs as tests (sonar.test.inclusions), so they are not in its list.
  // Sonar analyses only src/ (sonar.sources).
  const inSources = coverage.exclude.filter((pattern) => pattern.startsWith('src/'))
  assert.deepEqual(
    coverage.exclude.filter((pattern) => !pattern.startsWith('src/')),
    ['pre_loaders/*/src/dummy.ts', 'pre_loaders/*.spec.ts', 'pre_loaders/*.harness.ts', 'pre_loaders/*.fake.ts']
  )
  assert.deepEqual([SPECS, ...sonarList(properties, 'sonar.coverage.exclusions')].sort(), inSources.sort())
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
