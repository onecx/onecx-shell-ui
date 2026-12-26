import { HttpClient } from '@angular/common/http'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter, RouterModule } from '@angular/router'
import { BehaviorSubject, of, ReplaySubject } from 'rxjs'

import { AppStateService, Theme, ThemeService, UserService } from '@onecx/angular-integration-interface'
import { provideTranslateTestingService } from '@onecx/angular-testing'
import { provideSlotServiceMock } from '@onecx/angular-remote-components/mocks'

import { PortalViewportComponent } from '../shell/components/portal-viewport/portal-viewport.component'
import { shellMarkupImports } from '../shell/components/portal-viewport/portal-viewport-markup.fixtures'
import { RoutesService } from '../shell/services/routes.service'
import { WorkspaceConfigBffService } from 'src/app/shared/generated/api/workspaceConfig.service'
import { expectNoA11yViolations } from './axe-helper'

/** axe runs on a full view can exceed the default test timeout */
const axeTimeout = 60000

describe('Portal viewport accessibility (axe)', () => {
  let fixture: ComponentFixture<unknown> | undefined
  /** jsdom does not implement ResizeObserver, so the test installs a stub and restores it here. */
  const originalResizeObserver = globalThis.ResizeObserver

  afterEach(() => {
    // destroyAfterEach is disabled in this project, so remove the host element explicitly
    // to keep each test's DOM independent of the test order
    fixture?.destroy()
    ;(fixture?.nativeElement as HTMLElement | undefined)?.remove()
    fixture = undefined
    globalThis.ResizeObserver = originalResizeObserver
  })

  const workspace$ = new BehaviorSubject({
    baseUrl: '/home',
    workspaceName: 'Workspace',
    portalName: 'Portal',
    microfrontendRegistrations: []
  })
  const appStateService = {
    currentMfe$: { publish: jest.fn() },
    currentWorkspace$: workspace$,
    globalError$: new BehaviorSubject<string | undefined>(undefined)
  }

  async function renderPortalViewport(): Promise<HTMLElement> {
    // the slot group needs ResizeObserver on mount; the afterEach restores the previous value
    globalThis.ResizeObserver = class {
      observe = jest.fn()
      unobserve = jest.fn()
      disconnect = jest.fn()
    }
    const workspaceConfig = { getThemeFaviconByName: () => of() }
    const currentTheme$ = new ReplaySubject<Theme>(1)
    await TestBed.configureTestingModule({
      imports: [PortalViewportComponent],
      providers: [
        provideTranslateTestingService({}),
        provideRouter([]),
        { provide: AppStateService, useValue: appStateService },
        { provide: UserService, useValue: { profile$: of(null) } },
        { provide: ThemeService, useValue: { currentTheme$ } },
        { provide: HttpClient, useValue: { get: () => of() } },
        { provide: RoutesService, useValue: { showContent$: of(true) } },
        { provide: WorkspaceConfigBffService, useValue: workspaceConfig },
        // the portal viewport asks the slot service whether a slot group has content, to expose its landmark
        // only then; no assignment means an empty frame, which axe checks for empty landmarks
        provideSlotServiceMock()
      ]
    })
      // slot groups load remote components, which are out of scope for unit tests
      .overrideComponent(PortalViewportComponent, {
        set: {
          imports: [RouterModule, ...shellMarkupImports],
          schemas: [NO_ERRORS_SCHEMA]
        }
      })
      .compileComponents()
    // a favicon url makes the component use the mocked HttpClient instead of the generated BFF service
    currentTheme$.next({ name: 'theme', faviconUrl: '/favicon' })
    fixture = TestBed.createComponent(PortalViewportComponent)
    fixture.detectChanges()
    await fixture.whenStable()
    return fixture.nativeElement as HTMLElement
  }

  it(
    'given an empty frame, when the portal viewport is rendered, then it has no violations and only the header and main landmarks',
    async () => {
      const element = await renderPortalViewport()

      expect(element.querySelector('header')).not.toBeNull()
      // the footer is only in the DOM while its slot group has content, so an empty frame must not show it
      expect(element.querySelector('footer')).toBeNull()
      // axe cannot decide `landmark-one-main` without layout (reports it as incomplete in jsdom), so assert it here
      expect(element.querySelectorAll('main, [role="main"]')).toHaveLength(1)
      // page level rule `region`: all content must be inside landmarks
      await expectNoA11yViolations(element, { pageLevel: true })
    },
    axeTimeout
  )
})
