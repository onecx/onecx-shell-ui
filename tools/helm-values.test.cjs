const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const { findProblems } = require('./helm-values.js')
const { createShell, VALUES, BUILD, FEDERATION, VIEWPORT, GROUP, LIBRARY } = require('./helm-values.fixture.cjs')

test('given values that match the code, when checking, then there is no problem', async (t) => {
  assert.deepEqual(await findProblems(createShell(t)), [])
})

// valid ways to write the same thing
const MATCHES = [
  ['a component without its own share scope', [VALUES, "          shareScope: 'angular_22'\n", '']],
  [
    'the tag name, technology and type in the defaults',
    [VALUES, '          tagName: ocx-toast\n          technology: WEBCOMPONENTMODULE\n          type: COMPONENT\n', ''],
    [
      VALUES,
      '      spec:\n',
      '      spec:\n        tagName: ocx-toast\n        technology: WEBCOMPONENTMODULE\n        type: COMPONENT\n'
    ]
  ],
  ['an old slot name the shell still maps', [VALUES, '        search:\n', '        old-head:\n        search:\n']],
  [
    'a slot without a name, where its key counts',
    [VALUES, 'search:\n          name: search\n', 'search:\n          description: x\n']
  ],
  ['the root as path', [VALUES, '/shell/', '/']],
  ['a manifest that is switched on', [BUILD, 'shared,', 'shared, manifest: true,']],
  ['a constant assertion', [BUILD, "'angular_22'", "'angular_22' as const"]],
  ['a checked type', [FEDERATION, "'src/toast.main.ts' }", "'src/toast.main.ts' } satisfies Exposes"]],
  ['a quoted slot name', [VIEWPORT, 'name="extensions"', `[name]="'extensions'"`]],
  ['an attribute called name', [VIEWPORT, 'name="extensions"', `name="extensions" [attr.name]="'x'"`]],
  ['a suffix without spaces', [GROUP, "name() + '.end'", "name()+'.end'"]],
  [
    'a property of the class of an inline template',
    [
      'src/app/a.component.ts',
      null,
      `@Component({ template: '<ocx-slot [name]="slot"/>' }) class A { slot = 'search' }`
    ]
  ],
  [
    'a property of a class with a constant list of other inputs',
    [
      'src/app/a.component.ts',
      null,
      `@Component({ inputs: ['page'] as const, template: '<ocx-slot [name]="slot"/>' }) class A { slot = 'search' }`
    ]
  ],
  [
    'a comparison with the property of an inline template',
    [LIBRARY, 'this.columnSlot = "columns"', 'this.columnSlot = "columns"; this.columnSlot === "x"']
  ],
  ...['spec', 'harness', 'fixtures', 'fake'].map((kind) => [
    `a slot in a ${kind} file`,
    [`src/app/a.${kind}.ts`, null, `const template = '<ocx-slot name="other"/>'`]
  ])
]

for (const [name, ...edits] of MATCHES) {
  test(`given ${name}, when checking, then there is no problem`, async (t) => {
    assert.deepEqual(await findProblems(createShell(t, ...edits)), [])
  })
}

const runCli = (root) =>
  spawnSync(process.execPath, [path.join(__dirname, 'helm-values.js'), root], { encoding: 'utf8' })

test('given matching values, when run from the command line, then it exits with 0', (t) => {
  const { status, stdout } = runCli(createShell(t))

  assert.equal(status, 0)
  assert.match(stdout, /^PASSED/)
})

test('given a mismatch, when run from the command line, then it prints it and exits with 1', (t) => {
  const { status, stderr } = runCli(createShell(t, [VALUES, 'ocx-toast', 'ocx-other']))

  assert.equal(status, 1)
  assert.match(stderr, /- app\.operator\.microfrontend\.specs\.toast\.tagName: found "ocx-other"/)
})

test('given a file that is missing, when run from the command line, then it exits with 1', (t) => {
  const root = createShell(t)
  fs.rmSync(path.join(root, VALUES))

  assert.equal(runCli(root).status, 1)
})

test('given broken YAML, when run from the command line, then it names the file and prints no stack', (t) => {
  const { status, stderr } = runCli(createShell(t, [VALUES, 'spec:', 'spec: [']))

  assert.equal(status, 1)
  assert.match(stderr, /^FAILED: the check could not read what it compares\n- helm\/values\.yaml is not valid YAML: /)
  assert.doesNotMatch(stderr, /^ +at /m)
})
