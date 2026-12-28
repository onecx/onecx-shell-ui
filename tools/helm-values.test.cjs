const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const { findProblems } = require('./helm-values.js')

const VALUES = 'helm/values.yaml'
const BUILD = 'rspack.config.ts'
const FEDERATION = 'module-federation.config.ts'
const VIEWPORT = 'src/app/viewport.html'
const MAPPER = 'src/app/shell/utils/slot-names-mapper.ts'
const LIBRARY = 'node_modules/@onecx/lib/fesm2022/lib.mjs'
const BOOTSTRAP = 'src/toast.bootstrap.ts'
const MICROFRONTEND = 'app.operator.microfrontend'

const FILES = {
  [VALUES]: `
app:
  operator:
    microfrontend:
      entrySuffix: 'mf-manifest.json'
      spec:
        shareScope: 'angular_22'
      specs:
        toast:
          exposedModule: './Toast'
          shareScope: 'angular_22'
          tagName: ocx-toast
    slot:
      specs:
        head.start:
          name: head.start
        head.end:
          name: head.end
        extensions:
          name: extensions
        search:
          name: search
        columns:
          name: columns
`,
  [BUILD]: `plugins.push(new ModuleFederationPlugin({ exposes: mfConfig.exposes, shared, shareScope: 'angular_22' }, x))`,
  [FEDERATION]: `const config: Config = {
  name: 'shell',
  exposes: { './Toast': 'src/toast.main.ts' },
  shared: (name) => { const config = recommend(name); return config }
}
export default config`,
  'src/toast.main.ts': `import('./toast.bootstrap').catch(console.error)`,
  [BOOTSTRAP]: `bootstrapRemoteComponent(Toast, 'ocx-toast', true, [])`,
  'src/app/shell/components/slot-group/slot-group.component.html': `<ocx-slot [name]="name() + '.start'"></ocx-slot><ocx-slot [name]="name() + '.end'"></ocx-slot>`,
  [VIEWPORT]: `@if (theme) { <ocx-shell-slot-group name="head"></ocx-shell-slot-group> }<ocx-slot name="extensions"></ocx-slot>`,
  [MAPPER]: `export const slotNamesMapping: Record<string, string> = { 'old-head': 'head.start' }`,
  'package.json': JSON.stringify({ dependencies: { '@onecx/lib': '1', rxjs: '7' } }),
  'package-lock.json': JSON.stringify({ packages: { 'node_modules/@angular/core': { version: '22.0.1' } } }),
  [LIBRARY]: `class A { constructor() { this.columnSlot = "columns" } }
const a = { template: "<ocx-slot\\n *ngIf=\\"x\\" name=\\"search\\"></ocx-slot>" }
const b = { template: "<ocx-slot name=\\"{{columnSlot}}\\"></ocx-slot>" }`
}

/** A small shell whose values match its code, with `[file, search, replacement]` edits applied. */
function createShell(t, ...edits) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'helm-values-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const files = { ...FILES }
  for (const [file, search, replacement] of edits) {
    assert.ok(files[file].includes(search), `${file} does not contain ${search}`)
    files[file] = files[file].replaceAll(search, replacement)
  }
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), content)
  }
  return root
}

test('given values that match the code, when checking, then there is no problem', async (t) => {
  assert.deepEqual(await findProblems(createShell(t)), [])
})

const SCOPE_SOURCE = `(shareScope of ModuleFederationPlugin in ${BUILD})`

// one edit, and the problems it has to cause
const MISMATCHES = [
  {
    name: 'the share scope of the previous Angular version',
    edit: [VALUES, 'angular_22', 'angular_21'],
    problems: [
      `${MICROFRONTEND}.spec.shareScope: found "angular_21", expected "angular_22" ${SCOPE_SOURCE}`,
      `${MICROFRONTEND}.specs.toast.shareScope: found "angular_21", expected "angular_22" ${SCOPE_SOURCE}`
    ]
  },
  {
    name: 'a missing default share scope',
    edit: [VALUES, "      spec:\n        shareScope: 'angular_22'\n", ''],
    problems: [`${MICROFRONTEND}.spec.shareScope: found nothing, expected "angular_22" ${SCOPE_SOURCE}`]
  },
  {
    name: 'a missing entry suffix',
    edit: [VALUES, "entrySuffix: 'mf-manifest.json'", 'enabled: true'],
    problems: [
      `${MICROFRONTEND}.entrySuffix: found nothing, expected "mf-manifest.json" (manifest of rspack.config.ts)`
    ]
  },
  {
    name: 'a renamed manifest',
    edit: [BUILD, 'shared,', "shared, manifest: { fileName: 'shell' },"],
    problems: [
      `${MICROFRONTEND}.entrySuffix: found "mf-manifest.json", expected "shell.json" (manifest of rspack.config.ts)`
    ]
  },
  {
    name: 'a module that is not exposed',
    edit: [VALUES, './Toast', './Other'],
    problems: [
      `${MICROFRONTEND}.specs.toast.exposedModule: found "./Other", expected "./Toast" (exposes in ${FEDERATION})`
    ]
  },
  {
    name: 'a renamed custom element',
    edit: [BOOTSTRAP, 'ocx-toast', 'ocx-message'],
    problems: [
      `${MICROFRONTEND}.specs.toast.tagName: found "ocx-toast", expected "ocx-message" (bootstrapRemoteComponent in ${BOOTSTRAP})`
    ]
  },
  {
    name: 'no component',
    edit: [VALUES, '      specs:\n        toast:', '      other:\n        toast:'],
    problems: [`${MICROFRONTEND}.specs: found nothing, expected the exposed modules (exposes in ${FEDERATION})`]
  },
  {
    name: 'an Angular update that keeps the share scope',
    edit: ['package-lock.json', '22.0.1', '23.0.0'],
    problems: [`${BUILD} shareScope: found "angular_22", expected "angular_23" (@angular/core in package-lock.json)`]
  },
  {
    name: 'a slot that nothing renders',
    edit: [VALUES, '        extensions:\n', '        gone:\n          name: gone.start\n        extensions:\n'],
    problems: [
      'app.operator.slot.specs.gone: found "gone.start", expected the name of a slot in use (no template of the shell or its libraries has it)'
    ]
  },
  {
    name: 'a new slot in the shell',
    edit: [VIEWPORT, '<ocx-slot name', '<ocx-slot name="new"></ocx-slot><ocx-slot name'],
    problems: [
      'app.operator.slot.specs: found nothing, expected a slot named "new" (used by the shell\'s templates in src/)'
    ]
  },
  {
    name: 'a missing region of a slot group',
    edit: [VALUES, '        head.end:\n          name: head.end\n', ''],
    problems: [
      'app.operator.slot.specs: found nothing, expected a slot named "head.end" (used by the shell\'s templates in src/)'
    ]
  },
  {
    name: 'an old slot name mapped to an undeclared slot',
    edit: [MAPPER, "'head.start'", "'head.top'"],
    problems: [
      `app.operator.slot.specs: found nothing, expected a slot named "head.top" (used by slotNamesMapping in ${MAPPER})`
    ]
  },
  {
    name: 'a renamed library slot',
    edit: [LIBRARY, '"columns"', '"cols"'],
    problems: [
      'app.operator.slot.specs: found nothing, expected a slot named "cols" (used by a component of an installed @onecx library)',
      'app.operator.slot.specs.columns: found "columns", expected the name of a slot in use (no template of the shell or its libraries has it)'
    ]
  }
]

for (const { name, edit, problems } of MISMATCHES) {
  test(`given ${name}, when checking, then the path, both values and the source are named`, async (t) => {
    assert.deepEqual(await findProblems(createShell(t, edit)), problems)
  })
}

test('given a component without its own share scope, when checking, then the default counts', async (t) => {
  const edit = [VALUES, "          shareScope: 'angular_22'\n", '']

  assert.deepEqual(await findProblems(createShell(t, edit)), [])
})

test('given an old slot name the shell still maps, when checking, then it may stay declared', async (t) => {
  const edit = [VALUES, '        search:\n', '        old:\n          name: old-head\n        search:\n']

  assert.deepEqual(await findProblems(createShell(t, edit)), [])
})

test('given a slot without a name, when checking, then its key counts', async (t) => {
  const edit = [VALUES, '        search:\n          name: search\n', '        search:\n          description: x\n']

  assert.deepEqual(await findProblems(createShell(t, edit)), [])
})

// code the check cannot read must not count as a match
const UNREADABLE = [
  ['a computed share scope', [BUILD, "'angular_22'", 'scope()'], /cannot read `scope\(\)`/],
  ['no share scope', [BUILD, ", shareScope: 'angular_22'", ''], /has no shareScope/],
  ['spread options', [BUILD, 'shared,', '...shared,'], /cannot read `\.\.\.shared`/],
  ['a second federation plugin', [BUILD, 'plugins.push(', 'new ModuleFederationPlugin({}); f('], /exactly one new Mod/],
  ['exposes from elsewhere', [BUILD, 'mfConfig.exposes', 'other'], /exposes is `other`/],
  ['no manifest', [BUILD, 'shared,', 'manifest: false,'], /emits no manifest/],
  ['a computed exposed module', [FEDERATION, "'src/toast.main.ts'", 'file'], /cannot read `file`/],
  ['no federation config', [FEDERATION, 'const config: Config', 'const other'], /found no variable config/],
  ['a computed tag name', [BOOTSTRAP, "'ocx-toast'", 'TAG'], /cannot read `TAG`/],
  ['a computed slot name', [VIEWPORT, 'name="extensions"', '[name]="slot()"'], /cannot determine the slot name/],
  ['a slot without a name', [VIEWPORT, 'name="extensions"', ''], /<ocx-slot> has no name/],
  ['a slot group without a known pattern', [VIEWPORT, 'name="head"', '[name]="x"'], /cannot determine the slot name/],
  ['an unknown library slot name', [LIBRARY, 'this.columnSlot', 'this.other'], /value of the property columnSlot/],
  ['no slots in the shell', [VIEWPORT, 'ocx-', 'x-'], /found no slots/],
  ['no Angular version', ['package-lock.json', '@angular/core', 'other'], /version of @angular\/core/]
]

for (const [name, edit, message] of UNREADABLE) {
  test(`given ${name}, when checking, then it fails instead of skipping`, async (t) => {
    await assert.rejects(findProblems(createShell(t, edit)), message)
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
