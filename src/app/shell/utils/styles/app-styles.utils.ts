import { HttpClient } from '@angular/common/http'
import { firstValueFrom, from, throwError, timeout } from 'rxjs'

import { CONFIG_KEY, ConfigurationService } from '@onecx/angular-integration-interface'
import { updateStylesForMfeChange } from '@onecx/angular-utils/style'

import { Route } from 'src/app/shared/generated'

const DEFAULT_TIMEOUT_MS = 5000
// Browser timers fire at once for a longer delay
const MAX_TIMEOUT_MS = 2 ** 31 - 1

async function getTimeoutMs(configurationService: ConfigurationService): Promise<number> {
  const timeoutMs = Number(await configurationService.getProperty(CONFIG_KEY.STYLES_LOAD_TIMEOUT_MS))
  return timeoutMs > 0 && timeoutMs <= MAX_TIMEOUT_MS ? timeoutMs : DEFAULT_TIMEOUT_MS
}

/**
 * Resolves once the styles of the application are applied.
 * Rejects when this takes longer than STYLES_LOAD_TIMEOUT_MS. Styles that arrive later are still applied.
 */
export async function updateAppStyles(
  { productName, appId, url }: Route,
  httpClient: HttpClient,
  configurationService: ConfigurationService
): Promise<void> {
  const timeoutMs = await getTimeoutMs(configurationService)
  const createError = () => new Error(`The styles of ${appId} did not load within ${timeoutMs} ms`)
  const styles$ = from(updateStylesForMfeChange(productName, appId, httpClient, url))
  await firstValueFrom(styles$.pipe(timeout({ first: timeoutMs, with: () => throwError(createError) })))
}
