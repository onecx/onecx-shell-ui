const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')

function runPolicy(command) {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'install-script-policy-'))
  try {
    fs.mkdirSync(path.join(project, 'pre_loaders'))
    fs.writeFileSync(path.join(project, '.npmrc'), 'strict-allow-scripts=true\n')
    fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ scripts: { build: command } }))
    fs.writeFileSync(path.join(project, 'build-preloaders.sh'), '')
    return spawnSync(process.execPath, [path.join(__dirname, 'verify-install-script-policy.js')], {
      cwd: project,
      encoding: 'utf8'
    })
  } finally {
    fs.rmSync(project, { recursive: true, force: true })
  }
}

test('given a quoted false value, the policy command rejects the script', () => {
  const result = runPolicy('npm install --strict-allow-scripts="false"')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /script "build" must not pass/)
})

test('given a quoted flag assignment, the policy command rejects the script', () => {
  const result = runPolicy('npm install --strict-allow-scripts"=false"')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /script "build" must not pass/)
})

test('given an escaped false value, the policy command rejects the script', () => {
  const result = runPolicy('npm install --strict-allow-scripts="f"\\alse')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /script "build" must not pass/)
})

test('given a hyphenated environment override, the policy command rejects the script', () => {
  const result = runPolicy('env npm_config_dangerously-allow-all-scripts=true npm install')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /script "build" must not pass/)
})

test('given a quoted environment name, the policy command rejects the script', () => {
  const result = runPolicy("env 'npm_config_dangerously-allow-all-scripts'=true npm install")
  assert.equal(result.status, 1)
  assert.match(result.stderr, /script "build" must not pass/)
})

test('given strict mode remains enabled, the policy command accepts the script', () => {
  const result = runPolicy('npm install --strict-allow-scripts=true')
  assert.equal(result.status, 0)
  assert.match(result.stdout, /Install-script policy OK/)
})
