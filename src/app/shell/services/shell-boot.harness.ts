import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { ApplicationInitStatus, EnvironmentProviders, ModuleWithProviders, Provider, Type } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { FakeTopic } from '@onecx/accelerator'
import {
  AppStateService,
  ConfigurationService,
  IconService,
  ImageRepositoryService,
  PortalMessageService,
  RemoteComponentsService,
  ThemeService,
  UserService
} from '@onecx/angular-integration-interface'
import { SLOT_SERVICE, SlotService } from '@onecx/angular-remote-components'

export interface ShellBoot {
  imports?: (Type<unknown> | ModuleWithProviders<unknown>)[]
  providers?: (Provider | EnvironmentProviders | (Provider | EnvironmentProviders)[])[]
  isAuthenticated?: Promise<void>
  polyfillMode?: string
  events?: string[]
}

type Recorded = <T>(event: string, value: T) => T

function createAppState(recorded: Recorded, isAuthenticated: Promise<void>) {
  return {
    get isAuthenticated$() {
      return recorded('auth awaited', { isInitialized: isAuthenticated, publish: vi.fn() })
    },
    currentWorkspace$: new FakeTopic(),
    currentLocation$: new FakeTopic()
  }
}

function createConfiguration(recorded: Recorded, polyfillMode: string) {
  return {
    init: vi.fn(() => recorded('configuration initialized', undefined)),
    getProperty: vi.fn((key: string) =>
      recorded(`read ${key}`, Promise.resolve(key === 'AUTH_SERVICE' ? 'disabled' : polyfillMode))
    )
  }
}

function createThemeLibraries(recorded: Recorded) {
  const theme$ = new FakeTopic<{ name: string }>()
  const iconTopic = new FakeTopic<{ type: string; name?: string }>()
  return {
    theme$,
    themeService: {
      get currentTheme$() {
        return recorded('theme read', theme$)
      },
      baseUrlV1: ''
    },
    iconService: {
      get iconTopic() {
        return recorded('icon requests watched', iconTopic)
      }
    }
  }
}

/** Fakes of the OneCX libraries the shell boots with. `events` records when the shell first calls them. */
function createShellLibraries(boot: ShellBoot) {
  const { isAuthenticated = Promise.resolve(), polyfillMode = 'PERFORMANCE', events = [] } = boot
  const recorded: Recorded = (event, value) => {
    events.push(event)
    return value
  }
  return {
    events,
    ...createThemeLibraries(recorded),
    appState: createAppState(recorded, isAuthenticated),
    configuration: createConfiguration(recorded, polyfillMode),
    userService: { profile$: { publish: vi.fn() } },
    imageRepository: { imageRepositoryTopic: new FakeTopic() },
    remoteComponents: { remoteComponents$: new FakeTopic() },
    slots: { init: vi.fn(() => recorded('slots initialized', Promise.resolve())) }
  }
}

function libraryProviders(libraries: ReturnType<typeof createShellLibraries>) {
  return [
    { provide: AppStateService, useValue: libraries.appState },
    { provide: ConfigurationService, useValue: libraries.configuration },
    { provide: UserService, useValue: libraries.userService },
    { provide: ThemeService, useValue: libraries.themeService },
    { provide: IconService, useValue: libraries.iconService },
    { provide: ImageRepositoryService, useValue: libraries.imageRepository },
    { provide: RemoteComponentsService, useValue: libraries.remoteComponents },
    { provide: PortalMessageService, useValue: {} },
    { provide: SlotService, useValue: libraries.slots }
  ]
}

/** Runs the app initializers of the given imports and providers; `done` resolves once all of them finished. */
export function bootShell(boot: ShellBoot) {
  // jsdom lacks this browser API, which the scope polyfill uses on every added style
  vi.stubGlobal('CSSSupportsRule', class {})
  const libraries = createShellLibraries(boot)
  TestBed.configureTestingModule({
    imports: boot.imports ?? [],
    providers: [
      provideHttpClient(),
      provideRouter([]),
      { provide: SLOT_SERVICE, useExisting: SlotService },
      ...(boot.providers ?? []),
      provideHttpClientTesting(),
      ...libraryProviders(libraries)
    ]
  })
  const status = TestBed.inject(ApplicationInitStatus)
  const http = TestBed.inject(HttpTestingController)
  const requests = (part: string) => http.match((request) => request.url.includes(part))
  return { ...libraries, done: status.donePromise, requests }
}

/** Lets lazily imported initializer code and pending promises run. */
export function settle() {
  return new Promise((resolve) => setTimeout(resolve, 50))
}
