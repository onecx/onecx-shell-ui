const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')

const SCRIPT = path.join(__dirname, '..', 'copy-preloaders.sh')
const ALL = ['angular-18', 'angular-19', 'angular-20', 'angular-21', 'angular-22', 'react-19']
const built = (name) => `pre_loaders/${name}/dist/onecx-${name}-loader/main.js`
const copied = (name) => `dist/onecx-shell-ui/pre_loaders/onecx-${name}-loader/main.js`

// runs the real script in a temp workspace in which the given preloaders are built
function run(names, args = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'copy-preloaders-test-'))
  try {
    for (const name of names) {
      fs.mkdirSync(path.dirname(path.join(root, built(name))), { recursive: true })
      fs.writeFileSync(path.join(root, built(name)), name)
    }
    const result = spawnSync('bash', [SCRIPT, ...args], { cwd: root, encoding: 'utf8' })
    return { ...result, copied: ALL.filter((name) => fs.existsSync(path.join(root, copied(name)))) }
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

test('given all preloaders are built, when run, then all are copied and it succeeds', () => {
  const result = run(ALL)

  assert.equal(result.status, 0)
  assert.deepEqual(result.copied, ALL)
  assert.match(result.stdout, /All preloaders copied to shell dist\./)
})

test('given one preloader is not built, when run, then the others are copied and it fails naming it', () => {
  const result = run(ALL.filter((name) => name !== 'angular-19'))

  assert.equal(result.status, 1)
  assert.match(result.stderr, /pre_loaders\/angular-19\/dist\/onecx-angular-19-loader does not exist/)
  assert.deepEqual(result.copied, ['angular-18', 'angular-20', 'angular-21', 'angular-22', 'react-19'])
  assert.doesNotMatch(result.stdout, /All preloaders copied/)
})

test('given a preloader name, when run, then only that preloader is copied and required', () => {
  const result = run(['react-19', 'angular-18'], ['react-19'])

  assert.equal(result.status, 0)
  assert.deepEqual(result.copied, ['react-19'])
})
