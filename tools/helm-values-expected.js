// Reads from the code what `helm/values.yaml` has to say, for `helm-values.js`.
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')
const {
  calls,
  constructs,
  defaultExport,
  defaultImport,
  findOne,
  isDynamicImport,
  literalValue,
  parseFile,
  propertiesOf
} = require('./helm-values-source.js')
const { readSlotMapping, renderedSlots, SLOT_MAPPER } = require('./helm-values-slots.js')

const BUILD_CONFIG = 'rspack.config.ts'
const FEDERATION_CONFIG = 'module-federation.config.ts'
const PROXY_CONFIG = 'nginx/locations.conf'

function requiredProperty(properties, name, file) {
  if (!properties.has(name)) throw new Error(`${file}: found no ${name} in the federation options`)
  return properties.get(name)
}

function federationOptions(root) {
  const source = parseFile(path.join(root, BUILD_CONFIG))
  const plugin = findOne(source, constructs('ModuleFederationPlugin'), 'new ModuleFederationPlugin()')
  const options = propertiesOf(plugin.arguments[0])
  const exposes = requiredProperty(options, 'exposes', BUILD_CONFIG).getText()
  const importPath = defaultImport(source, 'mfConfig')
  if (exposes !== 'mfConfig.exposes' || `${importPath}.ts` !== `./${FEDERATION_CONFIG}`) {
    throw new Error(
      `${BUILD_CONFIG}: exposes is \`${exposes}\` with mfConfig from ${importPath}. ` +
        `Accepted: \`mfConfig.exposes\` with mfConfig from ./module-federation.config`
    )
  }
  return options
}

// The build names the manifest with this function of the plugin's own SDK.
function manifestFileName(options) {
  const manifest = options.has('manifest') ? literalValue(options.get('manifest')) : undefined
  if (manifest === false) throw new Error(`${BUILD_CONFIG}: the build emits no manifest (manifest: false)`)
  const { getManifestFileName } = createRequire(require.resolve('@module-federation/enhanced'))(
    '@module-federation/sdk'
  )
  return getManifestFileName(manifest).manifestFileName
}

// A script would also be loaded by its `remoteName`, which this check does not compare.
function requireModuleLibrary(options) {
  const { type } = literalValue(requiredProperty(options, 'library', BUILD_CONFIG))
  if (type !== 'module') throw new Error(`${BUILD_CONFIG}: the library type is ${type}. Accepted: module`)
}

function angularMajor(root) {
  const { packages } = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'))
  const major = /^\d+/.exec(packages['node_modules/@angular/core']?.version)?.[0]
  if (!major) throw new Error('package-lock.json: cannot determine the version of @angular/core')
  return major
}

/** The custom element an exposed module registers: its main file imports the bootstrap file that names it. */
function registeredTag(root, mainFile) {
  const main = path.join(root, mainFile)
  const imported = literalValue(
    findOne(parseFile(main), isDynamicImport, 'import(), the one of the bootstrap file').arguments[0]
  )
  const bootstrap = `${path.join(path.dirname(main), imported)}.ts`
  const call = findOne(parseFile(bootstrap), calls('bootstrapRemoteComponent'), 'bootstrapRemoteComponent()')
  return {
    value: literalValue(call.arguments[1]),
    source: `bootstrapRemoteComponent in ${path.relative(root, bootstrap)}`
  }
}

/** The exposed modules as a map from their name to the custom element each one registers. */
function exposedModules(root) {
  const config = propertiesOf(defaultExport(parseFile(path.join(root, FEDERATION_CONFIG))))
  const exposes = literalValue(requiredProperty(config, 'exposes', FEDERATION_CONFIG))
  if (Object.keys(exposes).length === 0) throw new Error(`${FEDERATION_CONFIG}: exposes is empty`)
  return new Map(Object.entries(exposes).map(([name, file]) => [name, registeredTag(root, file)]))
}

// `helm-values.js` expects a path that ends with `/`. That is only right while the proxy adds no `/` of its own.
function requireAppendedPath(root) {
  const config = fs.readFileSync(path.join(root, PROXY_CONFIG), 'utf8')
  const accepted = 'Accepted: `@@APP_BASE_HREF` with no `/` directly behind it'
  if (!config.includes('@@APP_BASE_HREF')) {
    throw new Error(`${PROXY_CONFIG}: found no \`@@APP_BASE_HREF\`. ${accepted}`)
  }
  if (config.includes('@@APP_BASE_HREF/')) {
    throw new Error(`${PROXY_CONFIG}: cannot read \`@@APP_BASE_HREF/\`. ${accepted}`)
  }
}

/** What the code says, each `value` with the `source` it was read from. */
async function readExpected(root) {
  const options = federationOptions(root)
  requireModuleLibrary(options)
  requireAppendedPath(root)
  return {
    shareScope: {
      value: literalValue(requiredProperty(options, 'shareScope', BUILD_CONFIG)),
      source: `shareScope of ModuleFederationPlugin in ${BUILD_CONFIG}`
    },
    angularScope: { value: `angular_${angularMajor(root)}`, source: '@angular/core in package-lock.json' },
    manifest: { value: manifestFileName(options), source: `manifest of ${BUILD_CONFIG}` },
    exposed: exposedModules(root),
    slots: await renderedSlots(root),
    slotMapping: { value: readSlotMapping(root), source: `slotNamesMapping in ${SLOT_MAPPER}` }
  }
}

module.exports = { readExpected, BUILD_CONFIG, FEDERATION_CONFIG }
