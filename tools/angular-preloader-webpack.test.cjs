const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

class FakeModifySourcePlugin {
  constructor(options) {
    this.rules = options.rules
  }
}

class FakeReplaceOperation {
  constructor(type, search, replace) {
    Object.assign(this, { type, search, replace })
  }
}

function transpile(file) {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  })
  return new Function('require', 'module', 'exports', outputText)
}

function load(file, stubs) {
  const module_ = { exports: {} }
  const requireStubbed = (id) => stubs[id] ?? load(path.join(path.dirname(file), `${id}.ts`), stubs)
  transpile(file)(requireStubbed, module_, module_.exports)
  return module_.exports
}

async function buildConfig(version, baseConfig) {
  const calls = {}
  const moduleFederationConfig = { name: `angular-${version}` }
  const exported = load(path.join(__dirname, `../pre_loaders/angular-${version}/webpack.config.ts`), {
    './module-federation.config': moduleFederationConfig,
    '@nx/angular/module-federation': {
      withModuleFederation: async (...args) => {
        calls.moduleFederation = args
        return (base) => base
      }
    },
    'modify-source-webpack-plugin': {
      ModifySourcePlugin: FakeModifySourcePlugin,
      ReplaceOperation: FakeReplaceOperation
    }
  })
  return { result: await exported.default(baseConfig), calls, moduleFederationConfig }
}

const baseConfig = () => ({
  mode: 'production',
  devtool: 'eval',
  plugins: ['base-plugin'],
  output: { path: '/dist', publicPath: '/' },
  module: { rules: ['rule'], parser: { css: { url: false }, javascript: { dynamicImportMode: 'lazy' } } }
})

const rulesOf = (plugin) => plugin.rules.map((rule) => rule.operations.map((operation) => ({ ...operation })))

const primeNgOperations = [
  {
    type: 'all',
    search: 'document\\.createElement\\(',
    replace: 'document.createElementFromPrimeNg({"this": this, "arguments": Array.from(arguments)},'
  },
  { type: 'all', search: 'Theme.setLoadedStyleName', replace: '(function(_){})' }
]

const angularCoreOperations = [
  {
    type: 'all',
    search: "this\\.doc\\.createElement\\(\\'style\\'",
    replace: "this.doc.createElementFromSharedStylesHost({'this': this, 'arguments': Array.from(arguments)},'style'"
  }
]

const preloaders = [
  { version: '18', shareScope: 'default', devtool: 'source-map', uniqueName: '\u{10FFFF}onecx-angular-18-loader' },
  { version: '21', shareScope: 'angular_21', devtool: 'eval', uniqueName: 'zzz_onecx-angular-21-loader' }
]

for (const { version, shareScope, devtool, uniqueName } of preloaders) {
  test(`given the Angular ${version} preloader, when built, then module federation uses the ${shareScope} scope`, async () => {
    const { calls, moduleFederationConfig } = await buildConfig(version, baseConfig())

    assert.deepEqual(calls.moduleFederation, [moduleFederationConfig, { shareScope }])
  })

  test(`given the Angular ${version} preloader, when built, then the devtool is ${devtool}`, async () => {
    const { result } = await buildConfig(version, baseConfig())

    assert.equal(result.devtool, devtool)
  })

  test(`given the Angular ${version} preloader, when built, then output is renamed and base settings are kept`, async () => {
    const { result } = await buildConfig(version, baseConfig())

    assert.equal(result.mode, 'production')
    assert.deepEqual(result.output, {
      path: '/dist',
      publicPath: 'auto',
      devtoolNamespace: `onecx-angular-${version}-loader`,
      uniqueName
    })
  })

  test(`given the Angular ${version} preloader, when built, then import.meta parsing is disabled`, async () => {
    const { result } = await buildConfig(version, baseConfig())

    assert.deepEqual(result.module, {
      rules: ['rule'],
      parser: { css: { url: false }, javascript: { dynamicImportMode: 'lazy', importMeta: false } }
    })
  })

  test(`given the Angular ${version} preloader, when built, then PrimeNG and Angular source patches follow the base plugins`, async () => {
    const { result } = await buildConfig(version, baseConfig())
    const [basePlugin, primeNg, angularCore] = result.plugins

    assert.equal(result.plugins.length, 3)
    assert.equal(basePlugin, 'base-plugin')
    assert.deepEqual(rulesOf(primeNg), [primeNgOperations])
    assert.deepEqual(rulesOf(angularCore), [angularCoreOperations])
  })

  test(`given the Angular ${version} preloader, when a module is checked, then only its own library is patched`, async () => {
    const { result } = await buildConfig(version, baseConfig())
    const [, primeNg, angularCore] = result.plugins

    assert.equal(primeNg.rules[0].test({ resource: '/node_modules/primeng/button.mjs' }), true)
    assert.equal(primeNg.rules[0].test({ resource: '/node_modules/@angular/core/core.mjs' }), false)
    assert.equal(primeNg.rules[0].test({}), false)
    assert.equal(angularCore.rules[0].test({ resource: '/node_modules/@angular/platform-browser/dom.mjs' }), true)
    assert.equal(angularCore.rules[0].test({ resource: '/node_modules/primeng/button.mjs' }), false)
    assert.equal(angularCore.rules[0].test({}), false)
  })
}
