import '@angular/compiler'
import '@analogjs/vitest-angular/setup-zone'
import { NgModule, provideZoneChangeDetection } from '@angular/core'
import { getTestBed } from '@angular/core/testing'
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing'

@NgModule({ providers: [provideZoneChangeDetection()] })
class ZoneTestingModule {}

// The OneCX libraries only recognize other test runners, so tell them that they run in a test.
vi.mock('@onecx/accelerator', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@onecx/accelerator')>()),
  isTest: () => true
}))

getTestBed().initTestEnvironment([BrowserTestingModule, ZoneTestingModule], platformBrowserTesting(), {
  teardown: {
    destroyAfterEach: false,
    rethrowErrors: true
  },
  errorOnUnknownElements: true,
  errorOnUnknownProperties: true
})

Object.defineProperty(globalThis, 'matchMedia', {
  value: (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false
  }),
  writable: true,
  configurable: true
})

// Ensure Module Federation runtime global exists in unit tests.
// In browser builds this is injected by the federation runtime.
Object.defineProperty(globalThis, '__FEDERATION__', {
  value: {
    __INSTANCES__: [
      {
        name: 'onecx_shell_ui',
        shareScopeMap: {}
      }
    ]
  },
  writable: true,
  configurable: true
})
