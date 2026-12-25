const assert = require('node:assert/strict')
const { test } = require('node:test')
const { runGate } = require('./sonar-staged.fixture.cjs')

const issue = (file, extra) => ({ component: `onecx_onecx-shell-ui:${file}`, rule: 'ts:S1', message: 'bad', ...extra })

test('given no staged source file, when the gate runs, then it passes without scanning', async () => {
  const result = await runGate({ staged: { 'README.md': 'doc\n' } })

  assert.equal(result.status, 0)
  assert.equal(result.stdout, 'sonar:staged: no staged source changes, nothing to analyze\n')
  assert.equal(result.scan, undefined)
})

test('given staged source and no SONAR_TOKEN, when the gate runs, then it fails naming the files', async () => {
  const result = await runGate({ env: { SONAR_TOKEN: '' } })

  assert.equal(result.status, 1)
  assert.match(result.stderr, /^sonar:staged needs SONAR_TOKEN .* to analyze: src\/a\.ts\n$/)
})

test('given a staged change that only removes lines, when the gate runs, then it passes without scanning', async () => {
  const result = await runGate({ committed: { 'src/a.ts': 'one\ntwo\n' }, staged: { 'src/a.ts': 'one\n' } })

  assert.equal(result.status, 0)
  assert.match(result.stdout, /have no added or changed lines, nothing to analyze\n/)
  assert.equal(result.scan, undefined)
})

test('given no issue on new code, when the gate runs, then it passes', async () => {
  const result = await runGate()

  assert.equal(result.status, 0)
  assert.equal(
    result.stdout,
    'sonar:staged: analyzing 1 staged file(s)\nsonar:staged: no issues on new or changed lines\n'
  )
  assert.equal(result.stderr, '')
})

test('given issues on new code, when the gate runs, then it lists them and fails', async () => {
  const pages = [[issue('src/a.ts', { line: 1 }), issue('src/a.ts'), issue('src/other.ts', { line: 1 })]]

  const result = await runGate({ sonar: { pages, total: 3 } })

  assert.equal(result.status, 1)
  assert.equal(
    result.stderr,
    'src/a.ts:1 [ts:S1] bad\nsrc/a.ts:? [ts:S1] bad\nsonar:staged found 2 issue(s) on new or changed lines\n'
  )
})

test('given a file-level issue on a modified file, when the gate runs, then it passes', async () => {
  const result = await runGate({
    committed: { 'src/a.ts': 'one\n' },
    staged: { 'src/a.ts': 'two\n' },
    sonar: { pages: [[issue('src/a.ts')]], total: 1 }
  })

  assert.equal(result.status, 0)
})

test('given more than one page of issues, when the gate runs, then issues of every page are reported', async () => {
  const pages = [[issue('src/a.ts', { line: 1 })], [issue('src/a.ts', { line: 1, message: 'worse' })]]

  const result = await runGate({ sonar: { pages, total: 501 } })

  assert.match(result.stderr, /bad\nsrc\/a\.ts:1 \[ts:S1\] worse\nsonar:staged found 2 issue/)
})

test('given staged sources and specs, when the gate runs, then the scanner gets them with the pull request settings', async () => {
  const staged = { 'src/app/a.ts': 'one\n', 'src/app/a.spec.ts': 'one\n' }

  const { scan } = await runGate({ staged, env: { USER: 'jane' } })

  const settings = scan.args.filter((arg) => !/^-Dsonar\.(working\.directory|host\.url)=/.test(arg))
  assert.deepEqual(settings, [
    '-Dsonar.projectKey=onecx_onecx-shell-ui',
    '-Dsonar.organization=onecx',
    '-Dsonar.inclusions=src/app/a.spec.ts,src/app/a.ts',
    '-Dsonar.test.inclusions=src/app/a.spec.ts',
    '-Dsonar.scm.disabled=true',
    '-Dsonar.pullrequest.key=precommit-jane',
    '-Dsonar.pullrequest.branch=precommit-jane',
    '-Dsonar.pullrequest.base=main'
  ])
  assert.equal(scan.token, 'secret')
})

test('given a project key and no user name, when the gate runs, then both apply to scan and issue search', async () => {
  const { scan, requests } = await runGate({ env: { SONAR_PROJECT_KEY: 'mine' } })

  const search = requests[1].url.searchParams
  assert.equal(scan.args[0], '-Dsonar.projectKey=mine')
  assert.equal(search.get('componentKeys'), 'mine')
  assert.equal(search.get('pullRequest'), 'precommit-local')
})

test('given a finished scan, when the gate runs, then it asks the server for that task with the token', async () => {
  const { requests } = await runGate()

  assert.equal(requests[0].url.search, '?id=T%3D1')
  assert.equal(requests[0].authorization, `Basic ${Buffer.from('secret:').toString('base64')}`)
})

test('given unstaged reports, when the gate runs, then the scanner sees them beside the staged files only', async () => {
  const unstaged = { 'reports/lcov.info': '', 'src/unstaged.ts': '' }

  const { scan } = await runGate({ unstaged })

  assert.deepEqual(scan.files.sort(), ['reports', 'reports/lcov.info', 'src', 'src/a.ts'])
})

test('given a finished gate run, when it exits, then the exported files are removed', async () => {
  const result = await runGate()

  assert.deepEqual(result.leftovers, [])
})
