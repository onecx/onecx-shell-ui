import { POLYFILL_SCOPE_MODE } from '@onecx/angular-integration-interface'
import { applyPerformancePolyfill, applyPrecisionPolyfill } from 'src/scope-polyfill/polyfill'

import { fetchPortalLayoutStyles, loadPortalLayoutStyles } from '../utils/styles/legacy-style.utils'
import { fetchShellStyles, loadShellStyles } from '../utils/styles/shell-styles.utils'
import { styleInitializer } from './style.initializer'

jest.mock('src/scope-polyfill/polyfill', () => ({
  applyPrecisionPolyfill: jest.fn(),
  applyPerformancePolyfill: jest.fn()
}))
jest.mock('../utils/styles/shell-styles.utils', () => ({
  fetchShellStyles: jest.fn().mockResolvedValue('shell-css'),
  loadShellStyles: jest.fn()
}))
jest.mock('../utils/styles/legacy-style.utils', () => ({
  fetchPortalLayoutStyles: jest.fn().mockResolvedValue('layout-css'),
  loadPortalLayoutStyles: jest.fn()
}))

beforeEach(() => jest.clearAllMocks())

const http = {} as any

function initialize(mode: string, isInitialized: Promise<void> = Promise.resolve()) {
  const configService = { getProperty: jest.fn().mockResolvedValue(mode) }
  const appState = { isAuthenticated$: { isInitialized } }
  return styleInitializer(configService as any, http, appState as any)
}

it('given the precision mode, when initialized, then only the precision polyfill is applied', async () => {
  await initialize(POLYFILL_SCOPE_MODE.PRECISION)

  expect(applyPrecisionPolyfill).toHaveBeenCalled()
  expect(applyPerformancePolyfill).not.toHaveBeenCalled()
})

it('given another mode, when initialized, then only the performance polyfill is applied', async () => {
  await initialize(POLYFILL_SCOPE_MODE.PERFORMANCE)

  expect(applyPerformancePolyfill).toHaveBeenCalled()
  expect(applyPrecisionPolyfill).not.toHaveBeenCalled()
})

it('given an authenticated user, when initialized, then the shell and portal layout styles are loaded', async () => {
  await initialize(POLYFILL_SCOPE_MODE.PERFORMANCE)

  expect(fetchShellStyles).toHaveBeenCalledWith(http)
  expect(loadShellStyles).toHaveBeenCalledWith('shell-css')
  expect(fetchPortalLayoutStyles).toHaveBeenCalledWith(http)
  expect(loadPortalLayoutStyles).toHaveBeenCalledWith('layout-css')
})

it('given a pending authentication, when initialized, then no styles are requested', async () => {
  void initialize(POLYFILL_SCOPE_MODE.PERFORMANCE, new Promise<void>(() => undefined))

  await new Promise((resolve) => setTimeout(resolve))

  expect(fetchShellStyles).not.toHaveBeenCalled()
  expect(fetchPortalLayoutStyles).not.toHaveBeenCalled()
})
