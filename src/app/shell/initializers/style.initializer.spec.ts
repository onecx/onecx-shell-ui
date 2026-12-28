import { HttpClient, provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { AppStateService, ConfigurationService, POLYFILL_SCOPE_MODE } from '@onecx/angular-integration-interface'

import { styleInitializer } from './style.initializer'

const originalAppendChild = HTMLElement.prototype.appendChild
const patience = { timeout: 20_000 }

beforeEach(() => {
  // jsdom lacks this browser API, which the scope polyfill uses on every added style
  vi.stubGlobal('CSSSupportsRule', class {})
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
})

afterEach(() => {
  HTMLElement.prototype.appendChild = originalAppendChild
  document.head.querySelectorAll('style').forEach((style) => style.remove())
  vi.restoreAllMocks()
})

// registered after the cleanup, so it runs before it: lazily imported initializer code must not patch what was restored
afterEach(() => vi.dynamicImportSettled())

function initialize(mode: string, isInitialized = Promise.resolve()) {
  const configService = { getProperty: () => Promise.resolve(mode) } as unknown as ConfigurationService
  const appState = { isAuthenticated$: { isInitialized } } as unknown as AppStateService
  return styleInitializer(configService, TestBed.inject(HttpClient), appState)
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50))
const stylesheetRequests = () => TestBed.inject(HttpTestingController).match(() => true)

async function requested(count: number) {
  const requests = stylesheetRequests()
  await vi.waitFor(() => expect(requests.push(...stylesheetRequests())).toBeGreaterThanOrEqual(count), patience)
  return requests
}

it.each([
  { mode: POLYFILL_SCOPE_MODE.PRECISION, observed: 'body' as const, ignored: 'head' as const },
  { mode: POLYFILL_SCOPE_MODE.PERFORMANCE, observed: 'head' as const, ignored: 'body' as const }
])('given the $mode mode, when initialized, then the $observed is polyfilled', async ({ mode, observed, ignored }) => {
  const observe = vi.spyOn(MutationObserver.prototype, 'observe')

  void initialize(mode, new Promise<void>(() => undefined))

  // the polyfill is imported lazily, which takes long on the first use
  await vi.waitFor(() => expect(observe).toHaveBeenCalledWith(document[observed], expect.anything()), patience)
  expect(observe).not.toHaveBeenCalledWith(document[ignored], expect.anything())
})

it('given an authenticated user, when initialized, then the shell and portal layout styles are loaded', async () => {
  const initialization = initialize(POLYFILL_SCOPE_MODE.PERFORMANCE)
  const manifests = await requested(2)
  manifests.forEach((request) => request.flush({}))
  const stylesheets = await requested(2)
  stylesheets.forEach((request) => request.flush(`.from-${request.request.url.slice(2, -4)} {}`))
  await initialization

  expect(document.head.textContent).toContain('.from-shell-styles')
  expect(document.head.textContent).toContain('.from-portal-layout-styles')
})

it('given a pending authentication, when initialized, then no styles are requested', async () => {
  void initialize(POLYFILL_SCOPE_MODE.PERFORMANCE, new Promise<void>(() => undefined))
  await settle()

  expect(stylesheetRequests()).toEqual([])
})
