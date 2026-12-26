const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const { stage, startCli, withSandbox, runGate } = require('./sonar-staged.fixture.cjs')

test('given a failing scanner, when the gate runs, then it fails and removes the export', async () => {
  const result = await runGate({ env: { FAKE_SCAN_EXIT: '3' } })

  assert.equal(result.status, 1)
  assert.equal(result.stderr, 'sonarqube-scanner failed (exit 3)\n')
  assert.deepEqual(result.leftovers, [])
})

test('given no installed scanner, when the gate runs, then it asks for npm ci', async () => {
  const result = await withSandbox({}, (sandbox) => {
    stage(sandbox, { 'src/a.ts': 'one\n' })
    fs.rmSync(path.join(sandbox.root, 'node_modules'), { recursive: true })
    return startCli(sandbox, { SONAR_TOKEN: 'secret' }).done
  })

  assert.equal(result.status, 1)
  assert.equal(result.stderr, 'sonarqube-scanner is not installed, run npm ci\n')
})

test('given a failed background task, when the gate runs, then it fails with the server message', async () => {
  const result = await runGate({ sonar: { taskStatus: 'FAILED', errorMessage: 'boom' } })

  assert.equal(result.status, 1)
  assert.equal(result.stderr, 'Sonar background task FAILED: boom\n')
})

test('given a canceled background task, when the gate runs, then it fails', async () => {
  const result = await runGate({ sonar: { taskStatus: 'CANCELED' } })

  assert.equal(result.stderr, 'Sonar background task CANCELED: \n')
})

test('given a rejecting Sonar API, when the gate runs, then it fails with path and status', async () => {
  const result = await runGate({ sonar: { httpStatus: 401 } })

  assert.equal(result.status, 1)
  assert.equal(result.stderr, 'Sonar API /api/ce/task?id=T%3D1 failed: 401 Unauthorized\n')
})

async function terminateDuringAnalysis(sandbox, sonar) {
  stage(sandbox, { 'src/a.ts': 'one\n' })
  const gate = startCli(sandbox, { SONAR_TOKEN: 'secret', SONAR_HOST_URL: sonar.url })
  await Promise.race([sonar.firstRequest, gate.done])
  gate.child.kill('SIGTERM')
  const result = await gate.done
  return { ...result, leftovers: fs.readdirSync(path.join(sandbox.root, 'tmp')) }
}

test('given a running analysis, when the gate is terminated, then it removes the export and exits with 143', async () => {
  const result = await withSandbox({ taskStatus: 'PENDING' }, terminateDuringAnalysis)

  assert.equal(result.status, 143)
  assert.deepEqual(result.leftovers, [])
})
