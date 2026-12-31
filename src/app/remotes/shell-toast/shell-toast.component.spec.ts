import { ChangeDetectorRef } from '@angular/core'
import { firstValueFrom } from 'rxjs'

import { REMOTE_COMPONENT_CONFIG, RemoteComponentConfig } from '@onecx/angular-utils'

import { advance, createShellToast, toastElements, useShellToastTestBed } from './shell-toast.component.harness'

describe('OneCXShellToastComponent', () => {
  useShellToastTestBed()

  it('given a remote component config, when it is set as input, then it is published', async () => {
    const { fixture } = createShellToast()
    const config: RemoteComponentConfig = {
      productName: 'prodName',
      appId: 'appId',
      baseUrl: 'base',
      permissions: ['permission']
    }

    fixture.componentRef.setInput('ocxRemoteComponentConfig', config)

    await expect(firstValueFrom(fixture.componentRef.injector.get(REMOTE_COMPONENT_CONFIG))).resolves.toEqual(config)
  })

  it('given the component, when a portal message is published, then it is added to the message service', () => {
    const { messageService, portalMessages } = createShellToast()
    const add = vi.spyOn(messageService, 'add')

    portalMessages.success({ summaryKey: 'TEST_SUCCESS_MESSAGE_KEY' })

    expect(add).toHaveBeenCalledTimes(1)
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success', summaryKey: 'TEST_SUCCESS_MESSAGE_KEY' })
    )
  })

  it('given a destroyed component, when a portal message is published, then nothing is added', () => {
    const { fixture, messageService, portalMessages } = createShellToast()
    const add = vi.spyOn(messageService, 'add')
    fixture.destroy()

    portalMessages.success({ summaryKey: 'TEST_SUCCESS_MESSAGE_KEY' })

    expect(add).not.toHaveBeenCalled()
  })

  it('given the component, when a portal message is published, then the toast is rendered without further events', () => {
    const { fixture, portalMessages } = createShellToast()

    portalMessages.success({ summaryKey: 'TEST_SUCCESS_MESSAGE_KEY' })
    vi.advanceTimersByTime(1)

    expect(toastElements(fixture)).toHaveLength(1)
  })

  it('given a message was just published, when the component is destroyed, then no change detection runs', () => {
    const { fixture, portalMessages } = createShellToast()
    const viewRef = Object.getPrototypeOf(fixture.componentRef.injector.get(ChangeDetectorRef)) as ChangeDetectorRef
    portalMessages.success({ summaryKey: 'TEST_SUCCESS_MESSAGE_KEY' })
    const detectChanges = vi.spyOn(viewRef, 'detectChanges')

    fixture.destroy()
    vi.advanceTimersByTime(1)

    expect(detectChanges).not.toHaveBeenCalled()
  })

  describe('with prefers-reduced-motion', () => {
    let originalMatchMedia: typeof globalThis.matchMedia

    beforeEach(() => {
      originalMatchMedia = globalThis.matchMedia
      globalThis.matchMedia = vi.fn((query: string) => ({
        ...originalMatchMedia(query),
        matches: query.includes('prefers-reduced-motion: reduce')
      }))
    })

    afterEach(() => {
      globalThis.matchMedia = originalMatchMedia
    })

    it('given reduced motion, when an error is published, then the toast is an assertive live region', async () => {
      const { fixture, portalMessages } = createShellToast()

      portalMessages.error({ summaryKey: 'REDUCED_MOTION_TOAST' })
      await advance(fixture, 1)

      const [message] = toastElements(fixture)
      expect(message.getAttribute('role')).toBe('alert')
      expect(message.getAttribute('aria-live')).toBe('assertive')
      expect(message.className).toContain('p-toast-message-error')
    })
  })
})
