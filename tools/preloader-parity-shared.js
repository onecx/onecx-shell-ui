/**
 * Reads a project's module federation shared map from its real build config
 * (rspack.config.ts of the shell, webpack.config.ts of a pre-loader), so the
 * check cannot drift from what the build actually shares.
 */
const fs = require('node:fs')
const path = require('node:path')
const { fork } = require('node:child_process')
const { createRequire } = require('node:module')

function sharedEntriesFromConfig(config) {
  const plugin = config.plugins?.find((entry) => entry?.constructor?.name === 'ModuleFederationPlugin')
  const { shared, shareScope = 'default' } = plugin?._options ?? {}
  if (!shared || Object.keys(shared).length === 0) {
    throw new Error('the build config yields no ModuleFederationPlugin shared map')
  }
  return Object.fromEntries(
    Object.entries(shared).map(([name, entry]) => [
      name,
      { shareScope: entry.shareScope ?? shareScope, singleton: entry.singleton, requiredVersion: entry.requiredVersion }
    ])
  )
}

// @nx/angular-rspack empties the output directory as soon as its config is created.
// Reading the shared map must not delete a built `dist`, so that step is disabled.
// Throws, before anything is deleted, if the package no longer has this helper.
function keepBuildOutput(projectRequire) {
  const packageRequire = createRequire(projectRequire.resolve('@nx/angular-rspack'))
  const helpers = packageRequire('./config/config-utils/helpers.js')
  if (typeof helpers.deleteOutputDir !== 'function') {
    throw new Error('@nx/angular-rspack has no deleteOutputDir helper to disable')
  }
  helpers.deleteOutputDir = () => Promise.resolve()
}

async function evaluateBuildConfig(directory) {
  const projectRequire = createRequire(path.join(directory, 'package.json'))
  projectRequire('@swc-node/register')
  const isShell = fs.existsSync(path.join(directory, 'rspack.config.ts'))
  if (isShell) {
    keepBuildOutput(projectRequire)
  }
  const buildConfig = projectRequire(isShell ? './rspack.config.ts' : './webpack.config.ts').default
  // a pre-loader config extends the base config Angular hands to it; an empty one is enough for the plugins
  const argument = isShell ? { configuration: 'production' } : { plugins: [], output: {}, module: { parser: {} } }
  return sharedEntriesFromConfig(await buildConfig(argument))
}

// Each project is evaluated in its own process: Nx binds its workspace root to the
// working directory, and every project has its own node_modules.
function loadSharedEntries(directory) {
  return new Promise((resolve, reject) => {
    const child = fork(__filename, { cwd: directory, env: { ...process.env, NX_DAEMON: 'false' } })
    let entries
    child.on('message', (message) => (entries = message))
    child.on('error', reject)
    child.on('exit', (code) =>
      entries ? resolve(entries) : reject(new Error(`reading the shared map in ${directory} failed (exit ${code})`))
    )
  })
}

if (require.main === module) {
  evaluateBuildConfig(process.cwd()).then(
    (entries) => process.send(entries, () => process.exit(0)),
    (error) => {
      console.error(error)
      process.exit(1)
    }
  )
}

module.exports = { loadSharedEntries, sharedEntriesFromConfig }
