import { TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { SlotService } from '@onecx/angular-remote-components'
import { UserProfile } from '@onecx/integration-interface'

import { SlotGroupComponent } from '../slot-group/slot-group.component'
import { createViewport, renderViewport, SlotServiceStub } from './portal-viewport.harness'

describe('PortalViewportComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('given layout settings in the user profile, when the viewport is created, then they are applied', () => {
    const profile = {
      accountSettings: { layoutAndThemeSettings: { menuMode: 'OVERLAY', colorScheme: 'DARK' } }
    } as UserProfile

    const { component } = createViewport({ profile })

    expect(component.menuMode).toBe('overlay')
    expect(component.colorScheme).toBe('dark')
  })

  it('given applied layout settings, when a profile without them arrives, then they are kept', () => {
    const profile = {
      accountSettings: { layoutAndThemeSettings: { menuMode: 'OVERLAY', colorScheme: 'DARK' } }
    } as UserProfile
    const { component, profile$ } = createViewport({ profile })

    profile$.next({} as UserProfile)

    expect(component.menuMode).toBe('overlay')
    expect(component.colorScheme).toBe('dark')
  })

  it('given no user profile, when the viewport is created, then the default layout settings are kept', () => {
    const { component } = createViewport()

    expect(component.menuMode).toBe('static')
    expect(component.colorScheme).toBe('light')
  })

  it('given a rendered viewport, when a global error is reported, then the error page is shown and logged', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { fixture, component, globalError$, root } = renderViewport()

    globalError$.next('failed')
    fixture.detectChanges()

    expect(component.globalErrMsg).toBe('failed')
    expect(root.querySelector('main ocx-shell-error')).not.toBeNull()
    expect(error).toHaveBeenCalledWith('global error')
  })

  it('given a rendered viewport, when an undefined global error is reported, then no error page is shown', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { fixture, component, globalError$, root } = renderViewport()

    globalError$.next(undefined)
    fixture.detectChanges()

    expect(component.globalErrMsg).toBeUndefined()
    expect(root.querySelector('ocx-shell-error')).toBeNull()
    expect(error).not.toHaveBeenCalledWith('global error')
  })

  it('given a viewport, when the header slot reports a failed logo, then the failure is remembered', () => {
    const { component } = createViewport()

    component.slotHeaderOutputs.imageLoadingFailed.emit(true)

    expect(component.themeLogoLoadingFailed).toBe(true)
  })

  it('given a new viewport, when no logo failed, then the logo failure is not remembered', () => {
    const { component } = createViewport()

    expect(component.themeLogoLoadingFailed).toBe(false)
  })

  it('given a rendered theme, when the header is shown, then its slot group styles the logo image', () => {
    const { fixture } = renderViewport({ theme: { name: 'theme' } })

    const header = fixture.debugElement
      .queryAll(By.directive(SlotGroupComponent))
      .find((group) => group.componentInstance.name() === 'onecx-shell-header')

    expect(header?.componentInstance.slotInputs()).toEqual({
      imageStyleClass: 'max-h-3rem max-w-9rem vertical-align-middle'
    })
  })

  it('given a slot group observed twice, when its content changes in between, then the later observer only gets the latest state', () => {
    const { component } = createViewport()
    const slots = TestBed.inject(SlotService) as unknown as SlotServiceStub
    const late: boolean[] = []
    component.headerHasContent$.subscribe()
    slots.slotsWithContent$.next(['onecx-shell-header.start'])
    slots.slotsWithContent$.next([])

    component.headerHasContent$.subscribe((hasContent) => late.push(hasContent))

    expect(late).toEqual([false])
  })

  it('given an observed slot group, when nobody observes it any more, then the slot service is not observed either', () => {
    const { component } = createViewport()
    const slots = TestBed.inject(SlotService) as unknown as SlotServiceStub
    const subscription = component.headerHasContent$.subscribe()

    subscription.unsubscribe()

    expect(slots.slotsWithContent$.observed).toBe(false)
  })
})
