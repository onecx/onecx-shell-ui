const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')

const SCRIPT = path.join(__dirname, '..', 'create-dummies.js')

function write(root, file, content) {
  const target = path.join(root, file)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, content)
}

// runs the real script in a temp workspace holding the given files
function run(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'create-dummies-test-'))
  try {
    for (const [file, content] of Object.entries(files)) write(root, file, content)
    const result = spawnSync(process.execPath, [SCRIPT], { cwd: root, encoding: 'utf8' })
    const dummy = path.join(root, 'pre_loaders/app/src/dummy.ts')
    return { ...result, dummy: fs.existsSync(dummy) ? fs.readFileSync(dummy, 'utf8') : undefined }
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

function preloader(dependencies, extraFiles = {}) {
  return {
    'pre_loaders/app/package.json': JSON.stringify({ dependencies }),
    'pre_loaders/app/src/main.ts': '',
    ...extraFiles
  }
}

function installed(name, content) {
  return { [`pre_loaders/app/node_modules/${name}/package.json`]: JSON.stringify(content) }
}

test('given exported subpaths, when run, then each is imported after its package in declaration order', () => {
  const exports = { '.': './a.js', './b': './b.js', './package.json': './package.json', './a/c': './c.js' }
  const result = run(
    preloader({ second: '1', first: '1' }, { ...installed('second', { exports }), ...installed('first', {}) })
  )

  assert.equal(result.status, 0)
  assert.equal(
    result.dummy,
    'import("second");\nimport("second/b");\nimport("second/a/c");\nimport("first");\nexport default {};\n'
  )
})

test('given a string exports field, when run, then only the package itself is imported', () => {
  const result = run(preloader({ dep: '1' }, installed('dep', { exports: './index.js' })))

  assert.equal(result.dummy, 'import("dep");\nexport default {};\n')
})

test('given exports without subpath keys, when run, then only the packages themselves are imported', () => {
  const extra = { ...installed('list', { exports: ['./a.js', './b.js'] }), ...installed('none', { exports: null }) }
  const result = run(preloader({ list: '1', none: '1' }, extra))

  assert.equal(result.dummy, 'import("list");\nimport("none");\nexport default {};\n')
  assert.equal(result.stderr, '')
})

test('given blacklisted packages and subpaths, when run, then they are not imported', () => {
  const exports = { './upgrade': './u.js', './http': './h.js' }
  const result = run(
    preloader({ '@nx/angular': '1', '@angular/common': '1' }, installed('@angular/common', { exports }))
  )

  assert.equal(result.dummy, 'import("@angular/common");\nimport("@angular/common/http");\nexport default {};\n')
})

test('given an uninstalled dependency, when run, then it is imported alone and the problem is logged', () => {
  const result = run(preloader({ missing: '1' }))

  assert.equal(result.status, 0)
  assert.equal(result.dummy, 'import("missing");\nexport default {};\n')
  assert.match(result.stderr, /Could not find package\.json for dependency missing/)
})

test('given a plain file beside the preloaders, when run, then it is ignored', () => {
  const result = run(preloader({}, { 'pre_loaders/shared.js': '' }))

  assert.equal(result.status, 0)
  assert.equal(result.dummy, 'export default {};\n')
})

test('given a preloader without package.json, when run, then it fails with the error', () => {
  const result = run({ 'pre_loaders/app/src/main.ts': '' })

  assert.equal(result.status, 1)
  assert.match(result.stderr, /^Error: .*ENOENT/)
  assert.equal(result.dummy, undefined)
})
