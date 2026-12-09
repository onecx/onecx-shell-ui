import { HttpClient } from '@angular/common/http'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import { AppStateService, Theme, ThemeService, UserService } from '@onecx/angular-integration-interface'
import { SlotService } from '@onecx/angular-remote-components'
import { UserProfile } from '@onecx/integration-interface'
import { BehaviorSubject, map, Observable, Subject } from 'rxjs'

import { WorkspaceConfigBffService } from 'src/app/shared/generated/api/workspaceConfig.service'
import { RoutesService } from '../../services/routes.service'
import { PortalViewportComponent } from './portal-viewport.component'

// A no-theme favicon lookup keeps these landmark tests away from FileReader and HTTP entirely
const BLANK_THEME: Theme = { name: 'landmarks' }

// Slot groups observe their rendered size; jsdom has no ResizeObserver
class LandmarkResizeObserverStub {
  observe = jest.fn()
  unobserve = jest.fn()
  disconnect = jest.fn()
}

Object.assign(globalThis, { ResizeObserver: LandmarkResizeObserverStub })

class LandmarkSlotServiceStub {
  readonly occupiedSlots$ = new BehaviorSubject<readonly string[]>([])

  isSomeComponentDefinedForSlot(slotName: string): Observable<boolean> {
    return this.occupiedSlots$.pipe(map((occupied) => occupied.includes(slotName)))
  }

  getComponentsForSlot(): Observable<never[]> {
    return new Observable<never>(() => undefined)
  }
}

interface RenderedViewport {
  readonly fixture: ComponentFixture<PortalViewportComponent>
  readonly root: HTMLElement
  readonly slots: LandmarkSlotServiceStub
}

const buildViewportWith = (occupied: readonly string[]): RenderedViewport => {
  const currentTheme$ = new Subject<Theme>()
  TestBed.configureTestingModule({
    imports: [PortalViewportComponent, TranslateModule.forRoot()],
    providers: [
      { provide: SlotService, useClass: LandmarkSlotServiceStub },
      provideRouter([]),
      { provide: AppStateService, useValue: { globalError$: new Subject<string | undefined>() } },
      { provide: UserService, useValue: { profile$: new BehaviorSubject<UserProfile | null>(null) } },
      { provide: ThemeService, useValue: { currentTheme$ } },
      { provide: HttpClient, useValue: { get: jest.fn(() => new Observable<Blob>()) } },
      { provide: RoutesService, useValue: {} },
      { provide: WorkspaceConfigBffService, useValue: undefined }
    ]
  })
  const translate = TestBed.inject(TranslateService)
  translate.setTranslation('en', { SHELL_LANDMARKS: { MAIN_NAVIGATION: 'Main navigation' } })
  translate.use('en')
  const fixture = TestBed.createComponent(PortalViewportComponent)
  const slots = TestBed.inject(SlotService) as unknown as LandmarkSlotServiceStub
  slots.occupiedSlots$.next(occupied)
  currentTheme$.next(BLANK_THEME)
  // The component caches the theme lookup in its constructor, so a second render pass is needed
  // before the landmark streams (shareReplay) resolve and the banner branch appears
  fixture.detectChanges()
  currentTheme$.next(BLANK_THEME)
  fixture.detectChanges()
  return { fixture, root: fixture.nativeElement as HTMLElement, slots }
}

const only = <T extends Element>(nodes: NodeListOf<T>, what: string): T => {
  expect(nodes).toHaveLength(1)
  return nodes[0]
}

describe('PortalViewportComponent landmark contracts', () => {
  describe('given slot content only on "onecx-shell-header.center" (where onecx-shell-horizontal-menu is mapped)', () => {
    // A horizontal menu lives inside the banner, so a dedicated navigation landmark is not created for it
    it('then the header stays a banner and no named navigation landmark exists (deliberate limitation)', () => {
      const { fixture, root } = buildViewportWith(['onecx-shell-header.center'])

      const header = only(root.querySelectorAll('header'), 'header')
      expect(header.getAttribute('role')).toBeNull()
      expect(root.querySelector('[role="navigation"]')).toBeNull()
      // The menu slot group sits next to the banner, inside the body wrapper
      expect(root.querySelector('.onecx-body-wrapper [name="onecx-shell-body-start"]')).not.toBeNull()
      expect(root.querySelector('[aria-label="Main navigation"]')).toBeNull()

      fixture.destroy()
    })
  })

  describe('given slot content only on "onecx-shell-body-start.start"', () => {
    it('then a navigation landmark labelled "Main navigation" exists outside the header', () => {
      const { fixture, root } = buildViewportWith(['onecx-shell-body-start.start'])

      const navigation = only(root.querySelectorAll('[role="navigation"]'), 'navigation')
      expect(navigation.getAttribute('aria-label')).toBe('Main navigation')
      expect(only(root.querySelectorAll('header'), 'header').contains(navigation)).toBe(false)

      fixture.destroy()
    })
  })

  describe('given no content on the footer slot group', () => {
    it('then the footer element and its slot group are unmounted instead of hidden', () => {
      const { fixture, root } = buildViewportWith([])

      expect(root.querySelector('[name="onecx-shell-footer"]')).toBeNull()
      expect(root.querySelector('footer')).toBeNull()

      // Deliberate: while the footer slot group stays unmounted, consumers subscribing to
      // SLOT_GROUP_RESIZED events for onecx-shell-footer receive no events at all.
      fixture.destroy()
    })
  })

  describe('given content on "onecx-shell-footer.end"', () => {
    it('then a footer element renders and wraps the footer slot group', () => {
      const { fixture, root } = buildViewportWith(['onecx-shell-footer.end'])

      const footer = only(root.querySelectorAll('footer'), 'footer')
      expect(footer.querySelector('[name="onecx-shell-footer"]')).not.toBeNull()

      fixture.destroy()
    })
  })

  describe('given footer content that moves away again', () => {
    it('then the footer element and slot group are removed once more', () => {
      const { fixture, root, slots } = buildViewportWith(['onecx-shell-footer.end'])

      slots.occupiedSlots$.next([])
      fixture.detectChanges()

      expect(root.querySelector('footer')).toBeNull()
      expect(root.querySelector('[name="onecx-shell-footer"]')).toBeNull()

      fixture.destroy()
    })
  })
})
