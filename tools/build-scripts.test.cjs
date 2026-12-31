const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')

const ROOT = path.join(__dirname, '..')
const { scripts } = require('../package.json')
const ALL = ['angular-18', 'angular-19', 'angular-20', 'angular-21', 'angular-22', 'react-19']

// a preloader build that logs its name and leaves its build output
const stubBuild = (name) =>
  `echo ${name} >> ../../build.log && mkdir -p dist/onecx-${name}-loader && touch dist/onecx-${name}-loader/main.js`

function write(root, file, content) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  fs.writeFileSync(path.join(root, file), content)
}

function stubWorkspace(root) {
  write(root, 'package.json', JSON.stringify({ scripts }))
  write(root, 'create-dummies.js', '')
  write(root, 'node_modules/.bin/nx', '#!/bin/sh\necho shell >> build.log\n')
  fs.chmodSync(path.join(root, 'node_modules/.bin/nx'), 0o755)
  for (const file of ['copy-preloaders.sh', 'build-preloaders.sh']) {
    fs.copyFileSync(path.join(ROOT, file), path.join(root, file))
  }
  for (const name of ALL) {
    write(root, `pre_loaders/${name}/package.json`, JSON.stringify({ scripts: { build: stubBuild(name) } }))
  }
}

// runs a script of the real package.json in a temp workspace whose builds only log
function build(script) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'build-scripts-test-'))
  try {
    stubWorkspace(root)
    const result = spawnSync('npm', ['run', script], { cwd: root, encoding: 'utf8' })
    const built = fs.readFileSync(path.join(root, 'build.log'), 'utf8').trim().split('\n')
    const copied = fs.readdirSync(path.join(root, 'dist/onecx-shell-ui/pre_loaders'))
    return { status: result.status, built, copied }
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

for (const name of ALL) {
  const script = name.startsWith('angular-') ? `build:${name.slice('angular-'.length)}` : `build:${name}`
  test(`given ${script}, when run, then only the ${name} preloader and the shell are built and copied`, () => {
    assert.deepEqual(build(script), { status: 0, built: [name, 'shell'], copied: [`onecx-${name}-loader`] })
  })
}

test('given the full build, when run, then every preloader and the shell are built and copied', () => {
  assert.deepEqual(build('build'), {
    status: 0,
    built: [...ALL, 'shell'],
    copied: ALL.map((name) => `onecx-${name}-loader`)
  })
})
