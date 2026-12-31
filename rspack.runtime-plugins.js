'use strict'

/**
 * The Module Federation runtime plugins of the Shell build. Nx sets `NX_MF_DEV_REMOTES` for its dev server; the
 * plugin it then needs is resolved through the subpath that `@nx/module-federation` exports.
 */
function resolveRuntimePlugins(env, { disableNxRuntimeLibraryControlPlugin }) {
  return env.NX_MF_DEV_REMOTES && !disableNxRuntimeLibraryControlPlugin
    ? [require.resolve('@nx/module-federation/runtime-library-control-plugin')]
    : undefined
}

module.exports = { resolveRuntimePlugins }
