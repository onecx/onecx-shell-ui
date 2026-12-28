import { UserProfile } from '@onecx/integration-interface'

import { createViewport, renderViewport } from './portal-viewport.harness'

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
})
