import { ModuleFederationConfig } from '@nx/module-federation'
import { getOneCXSharedRecommendations } from '@onecx/build-utils'
const config: ModuleFederationConfig = {
  name: 'onecx-shell-ui',
  exposes: {
    './OneCXShellToastComponent': 'src/app/remotes/shell-toast/shell-toast.component.main.ts'
  },
  shared: (libraryName, sharedConfig) => {
    if (libraryName === '@onecx/angular-testing') {
      return false
    }
    const config = getOneCXSharedRecommendations(libraryName, sharedConfig)
    // Angular packages are singletons, as in the pre-loader (checked by tools/preloader-parity.js)
    if (libraryName.startsWith('@angular/') && config instanceof Object) {
      config.singleton = true
    }
    return config
  }
}

export default config
