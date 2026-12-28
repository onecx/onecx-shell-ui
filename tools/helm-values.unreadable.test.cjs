const assert = require('node:assert/strict')
const { test } = require('node:test')
const { findProblems } = require('./helm-values.js')
const {
  createShell,
  VALUES,
  BUILD,
  FEDERATION,
  VIEWPORT,
  GROUP,
  LIBRARY,
  NGINX,
  BOOTSTRAP
} = require('./helm-values.fixture.cjs')

const INLINE = 'src/app/inline.component.ts'
const inline = (template) => [INLINE, null, `@Component({ template: ${template} }) class A {}`]
const inlineProperty = (body) => [
  INLINE,
  null,
  `@Component({ template: '<ocx-slot [name]="slot"/>' }) class A { ${body} }`
]

const withInputs = (inputs) => [
  INLINE,
  null,
  `@Component({ ${inputs}, template: '<ocx-slot [name]="slot"/>' }) class A { slot = 'search' }`
]

// code the check cannot read must not count as a match
const UNREADABLE = [
  ['a computed share scope', [BUILD, "'angular_22'", 'scope()'], /cannot read `scope\(\)`/],
  ['no share scope', [BUILD, ", shareScope: 'angular_22'", ''], /found no shareScope/],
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
  ['no slot group in the shell', [VIEWPORT, 'ocx-shell-slot-group', 'x-group'], /found no slots/],
  ['no single slot in the shell', [VIEWPORT, 'ocx-slot', 'x-slot'], /found no slots/],
  ['a broken template', [VIEWPORT, '}<ocx-slot', '<ocx-slot'], /viewport\.html: cannot parse the template/],
  [
    'an unknown region of a slot group',
    [GROUP, "name() + '.end'", 'end()'],
    /Accepted: \[name\]="name\(\) \+ '\.region'"/
  ],
  ['a property in an html template', [VIEWPORT, 'name="extensions"', '[name]="slot"'], /Accepted: name="slot"/],
  ['a script library', [BUILD, "type: 'module'", "type: 'var'"], /library type is var\. Accepted: module/],
  ['the federation config of another file', [BUILD, './module-federation.config', './other.config'], /from \.\/other/],
  [
    'an extended federation config',
    [FEDERATION, 'default config', 'default { ...config }'],
    /cannot read `\.\.\.config`/
  ],
  [
    'a changed federation config',
    [FEDERATION, 'export default', 'config.exposes = {}\nexport default'],
    /cannot read `config/
  ],
  ['no exposed module', [FEDERATION, "{ './Toast': 'src/toast.main.ts' }", '{}'], /exposes is empty/],
  ['two imports in the main file', ['src/toast.main.ts', '.catch', ";import('./other').catch"], /exactly one import/],
  ['a template put together from parts', inline('`<ocx-slot name="${a}"/>`'), /cannot read the template/],
  ['a template with any inserted part', inline('`${a}<ocx-slot name="new"/>`'), /cannot read the template/],
  ['a concatenated template', inline(`'<ocx-slot name="new"/>' + a`), /cannot read the template/],
  ['a text that mentions the element', inline(`'no <ocx-slot> found'`), /leave out the "<"/],
  ['an element created in code', [INLINE, null, `document.createElement('ocx-slot')`], /cannot read the slot/],
  ['a slot component created in code', [INLINE, null, 'view.createComponent(SlotComponent)'], /cannot read the slot/],
  ['a slot name from an input', inlineProperty(`@Input() slot = 'search'`), /value of the property slot/],
  ['a slot name with a second value', inlineProperty(`slot = 'search'; f() { this.slot = 'x' }`), /property slot/],
  ['a slot name that is computed later', inlineProperty(`slot = 'search'; f() { this.slot = g() }`), /property slot/],
  [
    'a slot name that is extended later',
    inlineProperty(`slot = 'search'; f() { this.slot += 'search' }`),
    /property slot/
  ],
  ['a slot name that is only computed', inlineProperty('slot = g()'), /property slot/],
  ['a slot name of another class', inlineProperty(`} class B { slot = 'search'`), /property slot/],
  ['a slot name from a listed input', withInputs("inputs: ['slot']"), /property slot/],
  ['a slot name from a renamed input', withInputs("inputs: ['slot: title']"), /property slot/],
  ['a slot name from an input written as an object', withInputs("inputs: [{ name: 'slot' }]"), /property slot/],
  ['a slot name with inputs from a constant', withInputs('inputs: INPUTS'), /property slot/],
  ['a slot name with inputs from a variable called inputs', withInputs('inputs'), /property slot/],
  ['a slot name with spread inputs', withInputs('inputs: [...INPUTS]'), /property slot/],
  ['a slot with two names', [VIEWPORT, 'name="extensions"', `name="extensions" [name]="'x'"`], /two names/],
  ['a slot with a name attribute only', [VIEWPORT, 'name="extensions"', `[attr.name]="'extensions'"`], /has no name/],
  ['a slot name from a compiled input', [LIBRARY, 'page: "page"', 'columnSlot: "columnSlot"'], /property columnSlot/],
  [
    'a merge key with a value of its own',
    [VALUES, '        toast:\n', '        toast:\n          <<: { remoteEntry: /x/remoteEntry.js }\n'],
    /helm\/values\.yaml: cannot read the merge key `<<`\. Accepted: /
  ],
  [
    'a merge key with a tag',
    [VALUES, '        toast:\n', '        toast:\n          !!merge <<: { remoteEntry: /x/remoteEntry.js }\n'],
    /cannot read the merge key/
  ],
  [
    'a merge key in a YAML 1.1 file',
    [VALUES, '\napp:', '%YAML 1.1\n---\n<<: { other: 1 }\napp:'],
    /cannot read the merge key/
  ],
  [
    'a merge key with an alias',
    [
      VALUES,
      "spec:\n        shareScope: 'angular_22'\n      specs:\n        toast:\n",
      "spec: &x\n        shareScope: 'angular_22'\n      specs:\n        toast:\n          <<: *x\n"
    ],
    /cannot read the merge key/
  ],
  [
    'a key that is written twice',
    [VALUES, 'path: /shell/', 'path: /x\n    path: /shell/'],
    /is not valid YAML: Map keys/
  ],
  ['a second YAML document', [VALUES, '\napp:', '\napp: {}\n---\napp:'], /is not valid YAML: .*multiple documents/],
  ['an nginx file with its own slash', [NGINX, 'HREFshell-bff', 'HREF/shell-bff'], /cannot read `@@APP_BASE_HREF\/`/],
  [
    'an nginx file without the path',
    [NGINX, '@@APP_BASE_HREF', '/shell/'],
    /locations\.conf: found no `@@APP_BASE_HREF`/
  ],
  ['no Angular version', ['package-lock.json', '@angular/core', 'other'], /version of @angular\/core/]
]

for (const [name, edit, message] of UNREADABLE) {
  test(`given ${name}, when checking, then it fails instead of skipping`, async (t) => {
    await assert.rejects(findProblems(createShell(t, edit)), message)
  })
}
