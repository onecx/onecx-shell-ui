import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { AppStateService, RemoteComponentsService } from '@onecx/angular-integration-interface'
import { provideTranslateTestingService } from '@onecx/angular-testing'
import { TranslateService } from '@ngx-translate/core'
import { Subject } from 'rxjs'

import { appRoutes, internalShellRoute } from './app.routes'
import { WorkspaceConfigBffService } from './shared/generated'
import { ParametersService } from './shell/services/parameters.service'
import { RoutesService } from './shell/services/routes.service'
import { workspaceConfigInitializer } from './shell/utils/workspace-config-initializer'

async function startShellAt(path: string) {
  history.replaceState(null, '', path)
  TestBed.configureTestingModule({
    providers: [
      provideRouter(appRoutes),
      { provide: WorkspaceConfigBffService, useValue: {} },
      { provide: RoutesService, useValue: {} },
      { provide: AppStateService, useValue: { currentMfe$: { publish: vi.fn() }, currentWorkspace$: new Subject() } },
      { provide: RemoteComponentsService, useValue: {} },
      { provide: ParametersService, useValue: {} },
      provideTranslateTestingService({ en: { NOT_FOUND_PAGE: { TITLE: 'Page not found' } } })
    ]
  })
  TestBed.inject(TranslateService).use('en')
  await TestBed.runInInjectionContext(() => workspaceConfigInitializer(vi.fn(), vi.fn()))
  return RouterTestingHarness.create()
}

describe('unknown internal shell paths', () => {
  afterEach(() => history.replaceState(null, '', '/'))

  it.each([`/${internalShellRoute}/foo`, `/${internalShellRoute}/about-shell/foo`])(
    'given the shell opened at %s, when navigating, then the not found page is shown',
    async (path) => {
      const harness = await startShellAt(path)

      await harness.navigateByUrl(path)

      expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('Page not found')
    }
  )
})
