import { HttpClient } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { TranslateModule } from '@ngx-translate/core'
import { AppStateService, Theme, ThemeService, UserService } from '@onecx/angular-integration-interface'
import { SlotService } from '@onecx/angular-remote-components'
import { UserProfile } from '@onecx/integration-interface'
import { BehaviorSubject, map, Observable, of, ReplaySubject, Subject } from 'rxjs'

import { WorkspaceConfigBffService } from 'src/app/shared/generated/api/workspaceConfig.service'
import { RoutesService } from '../../services/routes.service'
import { PortalViewportComponent } from './portal-viewport.component'

// Slot groups observe their rendered size; jsdom has no ResizeObserver
class ResizeObserverStub {
  observe = jest.fn()
  unobserve = jest.fn()
  disconnect = jest.fn()
}

Object.assign(globalThis, { ResizeObserver: ResizeObserverStub })

export class SlotServiceStub {
  readonly slotsWithContent$ = new BehaviorSubject<string[]>([])

  isSomeComponentDefinedForSlot(slotName: string): Observable<boolean> {
    return this.slotsWithContent$.pipe(map((slotNames) => slotNames.includes(slotName)))
  }

  getComponentsForSlot(): Observable<never[]> {
    return of([])
  }
}

export interface ViewportSetup {
  /** Theme which is already active when the viewport is created, none by default. */
  theme?: Theme
  profile?: UserProfile
  /** Response of the HTTP request for the favicon URL of a theme. */
  httpFavicon?: Observable<Blob>
  /** `null` stands for an unavailable service. */
  workspaceConfig?: { getThemeFaviconByName: (name: string) => Observable<Blob | undefined> } | null
  /** `null` stands for an unavailable service. */
  routesService?: Partial<RoutesService> | null
}

const createCollaborators = (setup: ViewportSetup) => {
  const currentTheme$ = new ReplaySubject<Theme>(1)
  if (setup.theme) currentTheme$.next(setup.theme)
  return {
    currentTheme$,
    globalError$: new Subject<string | undefined>(),
    profile$: new BehaviorSubject<UserProfile | null>(setup.profile ?? null),
    get: jest.fn(() => setup.httpFavicon)
  }
}

const configureViewport = (setup: ViewportSetup, collaborators: ReturnType<typeof createCollaborators>) => {
  const { currentTheme$, globalError$, profile$, get } = collaborators
  const { workspaceConfig = { getThemeFaviconByName: jest.fn(() => of()) }, routesService = {} } = setup
  TestBed.configureTestingModule({
    imports: [PortalViewportComponent, TranslateModule.forRoot()],
    providers: [
      { provide: SlotService, useClass: SlotServiceStub },
      provideRouter([]),
      { provide: AppStateService, useValue: { globalError$ } },
      { provide: UserService, useValue: { profile$ } },
      { provide: ThemeService, useValue: { currentTheme$ } },
      { provide: HttpClient, useValue: { get } },
      { provide: RoutesService, useValue: routesService }
    ]
  })
  // The service is provided in 'any', so the standalone injector of the component would create its own
  // instance next to the testing module: the replacement has to be provided on the component itself
  TestBed.overrideComponent(PortalViewportComponent, {
    add: { providers: [{ provide: WorkspaceConfigBffService, useValue: workspaceConfig }] }
  })
}

export const createViewport = (setup: ViewportSetup = {}) => {
  const collaborators = createCollaborators(setup)
  configureViewport(setup, collaborators)
  const fixture = TestBed.createComponent(PortalViewportComponent)
  const root: HTMLElement = fixture.nativeElement
  return { ...collaborators, fixture, component: fixture.componentInstance, root }
}

export const renderViewport = (setup: ViewportSetup = {}) => {
  const viewport = createViewport(setup)
  viewport.fixture.detectChanges()
  return viewport
}
