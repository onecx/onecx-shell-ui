import { APP_ID } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { TRANSLATION_PATH } from '@onecx/angular-utils'
import { ParametersTopic, PermissionsRpcTopic, PermissionsTopic } from '@onecx/integration-interface'
import { EMPTY } from 'rxjs'

import { AppModule } from './app.module'
import { internalShellRoute } from './app.routes'
import { bootShell, settle } from './shell/services/shell-boot.harness'
import { SHELL_APP_ID } from './shell/utils/styles/shared-styles-host-overwrites.utils'

const created = vi.hoisted(() => [] as string[])

vi.mock('@onecx/integration-interface', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@onecx/integration-interface')>()),
  ParametersTopic: vi.fn(),
  PermissionsTopic: vi.fn(),
  PermissionsRpcTopic: vi.fn()
}))

const originalAppendChild = HTMLElement.prototype.appendChild
const originalUrl = location.href
let events: string[] | undefined

/** The navigation focus service is the only initializer that listens to `keydown` on the document. */
function recordNavigationFocus(recorded: string[]) {
  const addEventListener = document.addEventListener.bind(document)
  vi.spyOn(document, 'addEventListener').mockImplementation((type, listener, options) => {
    if (type === 'keydown') recorded.push('navigation focus watched')
    addEventListener(type, listener, options)
  })
}

beforeEach(() => {
  created.length = 0
  events = undefined
  vi.mocked(ParametersTopic).mockImplementation(function () {
    created.push('parameters')
    return { publish: vi.fn(), destroy: vi.fn() } as unknown as ParametersTopic
  })
  vi.mocked(PermissionsTopic).mockImplementation(function () {
    created.push('routes')
    return { publish: vi.fn() } as unknown as PermissionsTopic
  })
  vi.mocked(PermissionsRpcTopic).mockImplementation(function () {
    return {
      pipe: () => {
        events?.push('permission requests watched')
        return EMPTY
      }
    } as unknown as PermissionsRpcTopic
  })
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  HTMLElement.prototype.appendChild = originalAppendChild
  history.replaceState({}, '', originalUrl)
  vi.restoreAllMocks()
})

// registered after the cleanup, so it runs before it: lazily imported initializer code must not patch what was restored
afterEach(() => vi.dynamicImportSettled())

it('given the app, when started, then the initializers run in the order they rely on', () => {
  const recorded: string[] = []
  events = recorded
  Object.defineProperty(window, 'onecxWebpackContainer', {
    configurable: true,
    set: () => recorded.push('federation container shared')
  })
  recordNavigationFocus(recorded)

  bootShell({ imports: [AppModule], events: recorded })

  expect(recorded.slice(0, recorded.indexOf('navigation focus watched') + 1)).toEqual([
    'theme read', // theme library
    'auth awaited', // workspace
    'permission requests watched',
    'configuration initialized',
    'auth awaited', // user profile
    'slots initialized',
    'read POLYFILL_SCOPE_MODE', // styles
    'federation container shared',
    'theme read', // images
    'theme read', // icons
    'icon requests watched',
    'navigation focus watched'
  ])
})

it('given an internal shell route, when started, then no workspace is requested but its services exist', async () => {
  history.replaceState({}, '', `/${internalShellRoute}/about-shell`)

  const shell = bootShell({ imports: [AppModule] })
  await settle()

  expect(created).toEqual(expect.arrayContaining(['parameters', 'routes']))
  expect(shell.requests('/workspaceConfig').map(({ request }) => request.method)).not.toContain('POST')
})

it('given the app module, when a microfrontend navigates with an invalid id, then the location is kept', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)

  history.pushState({ navigationId: -1 }, '', '/invalid')

  expect(location.pathname).not.toBe('/invalid')
})

it('given the app, when started, then its texts are loaded from its own assets', () => {
  bootShell({ imports: [AppModule] })

  expect(TestBed.inject(TRANSLATION_PATH)).toContain('assets/i18n/')
})

it("given the app, when started, then its styles carry the shell's own app id", () => {
  bootShell({ imports: [AppModule] })

  expect(TestBed.inject(APP_ID)).toBe(SHELL_APP_ID)
})
