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

// @nx/angular-rspack empties the output directory as soon as its config is created.
// Reading the shared map must not delete a built `dist`, so that step is disabled.
// Throws, before anything is deleted, if the package no longer has this helper.
function keepBuildOutput(rootRequire) {
  const packageRequire = createRequire(rootRequire.resolve('@nx/angular-rspack'))
  const helpers = packageRequire('./config/config-utils/helpers.js')
  if (typeof helpers.deleteOutputDir !== 'function') {
    throw new Error('@nx/angular-rspack has no deleteOutputDir helper to disable')
  }
  helpers.deleteOutputDir = async () => {}
}

async function loadSharedPackages(root) {
  process.env.NX_DAEMON = 'false'
  const rootRequire = createRequire(path.join(root, 'package.json'))
  keepBuildOutput(rootRequire)
  rootRequire('@swc-node/register')
  const buildConfig = rootRequire('./rspack.config.ts').default
  return sharedPackagesFromConfig(await buildConfig({ configuration: 'production' }))
}

module.exports = { loadSharedPackages, sharedPackagesFromConfig }
