import { Provider } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router'
import { BehaviorSubject, of } from 'rxjs'

import { AppStateService } from '@onecx/angular-integration-interface'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import { ErrorPageComponent } from '../error/components/error-page/error-page.component'
import { HomeComponent } from '../home/components/home/home.component'
import { InitializationErrorPageComponent } from '../init-error/components/initialization-error-page/initialization-error-page.component'
import { PageNotFoundComponent } from '../not-found/components/not-found-page/not-found-page.component'
import { AppLoadingSpinnerComponent } from '../shell/components/app-loading-spinner/app-loading-spinner.component'
import { GlobalErrorComponent } from '../shell/components/error-component/global-error.component'
import { expectNoA11yViolations } from './axe-helper'

/**
 * Renders the real templates of the shell views and runs axe on them, so regressions in accessible names,
 * landmarks and headings fail the unit tests. Remote slots (`ocx-slot`, `ocx-shell-slot-group`) and the
 * router outlet content are not rendered in unit tests; the surrounding shell markup is.
 * The portal viewport frame is checked in `portal-viewport.a11y.spec.ts`.
 */

/** axe runs on a full view can exceed the default test timeout */
const axeTimeout = 60000

describe('Shell views accessibility (axe)', () => {
  let fixture: ComponentFixture<unknown> | undefined
  afterEach(() => {
    // destroyAfterEach is disabled in this project, so remove the host element explicitly
    // to keep each test's DOM independent of the test order
    fixture?.destroy()
    ;(fixture?.nativeElement as HTMLElement | undefined)?.remove()
    fixture = undefined
  })

  /** jsdom reports `page-has-heading-one` as incomplete, so the heading is asserted directly */
  function expectSingleH1(element: HTMLElement): void {
    const headings = element.querySelectorAll('h1')
    expect(headings).toHaveLength(1)
    expect(headings[0].textContent?.trim()).not.toBe('')
  }

  async function render<T>(component: new () => T, providers: Provider[] = []): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [component],
      providers: [provideTranslateTestingService({}), provideRouter([]), ...providers]
    }).compileComponents()
    fixture = TestBed.createComponent(component)
    fixture.detectChanges()
    await fixture.whenStable()
    return fixture.nativeElement as HTMLElement
  }

  const workspace$ = new BehaviorSubject({
    baseUrl: '/home',
    workspaceName: 'Workspace',
    portalName: 'Portal',
    microfrontendRegistrations: []
  })
  const appStateService = {
    currentMfe$: { publish: vi.fn() },
    currentWorkspace$: workspace$,
    globalError$: new BehaviorSubject<string | undefined>(undefined)
  }

  it(
    'given no error details, when the global error view is rendered, then it has a heading and no violations',
    async () => {
      const element = await render(GlobalErrorComponent, [
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => null } } } }
      ])
      expectSingleH1(element)
      await expectNoA11yViolations(element)
    },
    axeTimeout
  )

  // The spinner is purely visual markup without text, role or label, so axe has nothing to check here;
  // this only guards against introducing invalid markup. It does not verify that loading is announced.
  it(
    'given the loading spinner, when it is rendered, then its markup has no violations',
    async () => {
      await expectNoA11yViolations(await render(AppLoadingSpinnerComponent))
    },
    axeTimeout
  )

  it(
    'given a workspace, when the 404 page is rendered, then it offers a link action and has no violations',
    async () => {
      const element = await render(PageNotFoundComponent, [{ provide: AppStateService, useValue: appStateService }])
      // the action is a routerLink anchor, not a button
      const action = element.querySelector('#onecxNotFoundPageAction')
      expect(action?.tagName).toBe('A')
      expect(action?.textContent?.trim()).not.toBe('')
      expectSingleH1(element)
      await expectNoA11yViolations(element)
    },
    axeTimeout
  )

  it(
    'given error details, when the initialization error page is rendered, then it has a heading and no violations',
    async () => {
      const fragment = new URLSearchParams({ message: 'Failed', requestedUrl: 'http://example.com' }).toString()
      const element = await render(InitializationErrorPageComponent, [
        { provide: ActivatedRoute, useValue: { fragment: of(fragment) } }
      ])
      expectSingleH1(element)
      await expectNoA11yViolations(element)
    },
    axeTimeout
  )

  it(
    'given a workspace, when the home view is rendered, then it has no violations',
    async () => {
      const element = await render(HomeComponent, [{ provide: AppStateService, useValue: appStateService }])
      await expectNoA11yViolations(element)
    },
    axeTimeout
  )

  it(
    'given a requested path, when the generic error page is rendered, then it has a heading and no violations',
    async () => {
      const element = await render(ErrorPageComponent, [
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ requestedApplicationPath: 'some/path' })) }
        }
      ])
      expectSingleH1(element)
      await expectNoA11yViolations(element)
    },
    axeTimeout
  )
})
