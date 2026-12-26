/**
 * Reads the shell's module federation shared map from the real rspack.config.ts,
 * so the check cannot drift from what the build actually shares.
 */
const path = require('node:path')
const { createRequire } = require('node:module')

function sharedPackagesFromConfig(config) {
  const plugin = config.plugins?.find((entry) => entry?.constructor?.name === 'ModuleFederationPlugin')
  const shared = plugin?._options?.shared
  if (!shared || Object.keys(shared).length === 0) {
    throw new Error('rspack.config.ts yields no ModuleFederationPlugin shared map')
  }
  return Object.keys(shared)
}

async function loadSharedPackages(root) {
  process.env.NX_DAEMON = 'false'
  const rootRequire = createRequire(path.join(root, 'package.json'))
  rootRequire('@swc-node/register')
  const buildConfig = rootRequire('./rspack.config.ts').default
  return sharedPackagesFromConfig(await buildConfig({ configuration: 'production' }))
}

module.exports = { loadSharedPackages, sharedPackagesFromConfig }
