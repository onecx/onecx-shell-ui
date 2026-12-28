import type { HttpClient } from '@angular/common/http'
import {
  AppStateService,
  CONFIG_KEY,
  ConfigurationService,
  POLYFILL_SCOPE_MODE
} from '@onecx/angular-integration-interface'

async function applyScopePolyfill(configService: ConfigurationService) {
  const mode = await configService.getProperty(CONFIG_KEY.POLYFILL_SCOPE_MODE)
  const polyfill = await import('src/scope-polyfill/polyfill')
  if (mode === POLYFILL_SCOPE_MODE.PRECISION) {
    polyfill.applyPrecisionPolyfill()
  } else {
    polyfill.applyPerformancePolyfill()
  }
}

async function applyShellStyles(http: HttpClient, appStateService: AppStateService) {
  const [{ fetchShellStyles, loadShellStyles }] = await Promise.all([
    import('../utils/styles/shell-styles.utils'),
    appStateService.isAuthenticated$.isInitialized
  ])
  loadShellStyles(await fetchShellStyles(http))
}

async function applyPortalLayoutStyles(http: HttpClient, appStateService: AppStateService) {
  const [{ fetchPortalLayoutStyles, loadPortalLayoutStyles }] = await Promise.all([
    import('../utils/styles/legacy-style.utils'),
    appStateService.isAuthenticated$.isInitialized
  ])
  loadPortalLayoutStyles(await fetchPortalLayoutStyles(http))
}

export async function styleInitializer(
  configService: ConfigurationService,
  http: HttpClient,
  appStateService: AppStateService
) {
  await applyScopePolyfill(configService)
  await Promise.all([applyShellStyles(http, appStateService), applyPortalLayoutStyles(http, appStateService)])
}
