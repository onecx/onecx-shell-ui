// A small shell for the tests of `helm-values.js`.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const VALUES = 'helm/values.yaml'
const BUILD = 'rspack.config.ts'
const FEDERATION = 'module-federation.config.ts'
const VIEWPORT = 'src/app/viewport.html'
const MAPPER = 'src/app/shell/utils/slot-names-mapper.ts'
const GROUP = 'src/app/shell/components/slot-group/slot-group.component.html'
const LIBRARY = 'node_modules/@onecx/lib/fesm2022/lib.mjs'
const NGINX = 'nginx/locations.conf'
const BOOTSTRAP = 'src/toast.bootstrap.ts'
const MICROFRONTEND = 'app.operator.microfrontend'

const FILES = {
  [VALUES]: `
app:
  routing:
    enabled: true
    path: /shell/
  operator:
    microfrontend:
      enabled: true
      entrySuffix: 'mf-manifest.json'
      spec:
        shareScope: 'angular_22'
      specs:
        toast:
          exposedModule: './Toast'
          shareScope: 'angular_22'
          tagName: ocx-toast
          technology: WEBCOMPONENTMODULE
          type: COMPONENT
    slot:
      enabled: true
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
  [BUILD]: `import mfConfig from './module-federation.config'
plugins.push(new ModuleFederationPlugin({ library: { type: 'module' }, exposes: mfConfig.exposes, shared, shareScope: 'angular_22' }, x))`,
  [FEDERATION]: `const config: Config = {
  name: 'shell',
  exposes: { './Toast': 'src/toast.main.ts' },
  shared: (name) => { const config = recommend(name); return config }
}
export default config`,
  'src/toast.main.ts': `import('./toast.bootstrap').catch(console.error)`,
  [BOOTSTRAP]: `bootstrapRemoteComponent(Toast, 'ocx-toast', true, [])`,
  [GROUP]: `<ocx-slot [name]="name() + '.start'"></ocx-slot><ocx-slot [name]="name() + '.end'"></ocx-slot>`,
  [VIEWPORT]: `@if (theme) { <ocx-shell-slot-group name="head"></ocx-shell-slot-group> }<ocx-slot name="extensions"></ocx-slot>`,
  [MAPPER]: `export const slotNamesMapping: Record<string, string> = { 'old-head': 'head.start' }`,
  [NGINX]: 'location @@APP_BASE_HREFshell-bff/ { }\nrewrite ^@@APP_BASE_HREF(.*)$ /$1 break;',
  'package.json': JSON.stringify({ dependencies: { '@onecx/lib': '1', rxjs: '7' } }),
  'package-lock.json': JSON.stringify({ packages: { 'node_modules/@angular/core': { version: '22.0.1' } } }),
  [LIBRARY]: `var A = class A {
  constructor() { this.columnSlot = "columns" }
  static { this.cmp = declare({ inputs: { page: "page" }, template: "<ocx-slot name=\\"{{columnSlot}}\\"></ocx-slot>" }) }
}
metadata({ decorators: [{ args: [{ template: "<ocx-slot name=\\"{{columnSlot}}\\"></ocx-slot>" }] }] })
const b = { template: "<ocx-slot\\n *ngIf=\\"x\\" name=\\"search\\"></ocx-slot>" }`
}

/** A small shell whose values match its code, with `[file, search, replacement]` edits applied, a new file has the search `null`. */
function createShell(t, ...edits) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'helm-values-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const files = { ...FILES }
  for (const [file, search, replacement] of edits) {
    if (search === null) {
      files[file] = replacement
      continue
    }
    assert.ok(files[file].includes(search), `${file} does not contain ${search}`)
    files[file] = files[file].replaceAll(search, replacement)
  }
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), content)
  }
  return root
}

module.exports = {
  createShell,
  VALUES,
  BUILD,
  FEDERATION,
  VIEWPORT,
  MAPPER,
  GROUP,
  LIBRARY,
  NGINX,
  BOOTSTRAP,
  MICROFRONTEND
}
