import { registerGlobalPlugins } from '@module-federation/enhanced/runtime'
import mfRuntimePlugin, { loadAllowedPackageGroupsForMFPlugin } from './app/shell/plugins/mf-runtime-plugin'

// Make shell federation instance is available globally
const shellInstance = __FEDERATION__.__INSTANCES__[0]
;(globalThis as any)['onecxFederationInstance'] = shellInstance

const registerPlugins = async () => {
  await loadAllowedPackageGroupsForMFPlugin()
  registerGlobalPlugins([mfRuntimePlugin()])
}

window['onecxPreloaders'] ??= {}

const bootstrapShell = async () => {
  await registerPlugins()
  await import('./bootstrap')
}

bootstrapShell().catch((err) => console.error(err))
