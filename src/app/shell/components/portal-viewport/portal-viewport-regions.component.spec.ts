import { TestBed } from '@angular/core/testing'
import { TranslateService } from '@ngx-translate/core'
import { SlotService } from '@onecx/angular-remote-components'

import { renderViewport, SlotServiceStub } from './portal-viewport.harness'

const slotService = () => TestBed.inject(SlotService) as unknown as SlotServiceStub

const renderWithSlots = (slotsWithContent: string[]) => {
  const viewport = renderViewport({ theme: { name: 'theme' } })
  slotService().slotsWithContent$.next(slotsWithContent)
  const translate = TestBed.inject(TranslateService)
  translate.setTranslation('en', { SHELL_LANDMARKS: { MAIN_NAVIGATION: 'Main navigation' } })
  translate.use('en')
  viewport.fixture.detectChanges()
  return viewport
}

const query = (root: HTMLElement, selector: string) => root.querySelector(selector) as HTMLElement

// A <header> outside of sectioning content is an implicit banner unless its role is overridden
const expectBanner = (root: HTMLElement) => {
  const headers = root.querySelectorAll('header')
  expect(headers).toHaveLength(1)
  expect(headers[0].hasAttribute('role')).toBe(false)
}

const expectNoBanner = (root: HTMLElement) => {
  expect(query(root, 'header').getAttribute('role')).toBe('none')
}

describe('PortalViewportComponent regions', () => {
  it('given a standard workspace, when rendered, then banner, named navigation and one contentinfo exist', () => {
    const { root } = renderWithSlots([
      'onecx-shell-header.start',
      'onecx-shell-body-start.start',
      'onecx-shell-body-footer.start'
    ])

    expectBanner(root)
    const navigation = root.querySelectorAll('[role="navigation"]')
    expect(navigation).toHaveLength(1)
    expect(navigation[0].getAttribute('name')).toBe('onecx-shell-body-start')
    expect(navigation[0].getAttribute('aria-label')).toBe('Main navigation')
    const contentInfo = root.querySelectorAll('[role="contentinfo"], footer')
    expect(contentInfo).toHaveLength(1)
    expect(contentInfo[0].getAttribute('name')).toBe('onecx-shell-body-footer')
  })

  // The horizontal menu is mapped into the header slot group, so it gets no navigation landmark (deliberate limitation)
  it.each(['onecx-shell-header.center', 'onecx-shell-header.end'])(
    'given content only on %s, when rendered, then the header is the banner and no navigation exists',
    (slot) => {
      const { root } = renderWithSlots([slot])

      expectBanner(root)
      expect(root.querySelector('[role="navigation"]')).toBeNull()
      expect(root.querySelector('[aria-label="Main navigation"]')).toBeNull()
    }
  )

  it('given content only on other slot groups, when rendered, then the header is not a banner', () => {
    const { root } = renderWithSlots(['onecx-shell-body-start.center', 'onecx-shell-footer.end'])

    expectNoBanner(root)
  })

  it('given header and body start content, when rendered, then banner and navigation are separate', () => {
    const { root } = renderWithSlots(['onecx-shell-header.end', 'onecx-shell-body-start.center'])

    expectBanner(root)
    expect(root.querySelectorAll('[role="navigation"]')).toHaveLength(1)
    expect(query(root, 'header').contains(query(root, '[role="navigation"]'))).toBe(false)
  })

  it('given header content, when rendered, then no hard-coded region "Start" is exposed', () => {
    const { root } = renderWithSlots(['onecx-shell-header.center'])

    expect(root.querySelector('section')).toBeNull()
    expect(root.querySelector('[aria-label="Start"]')).toBeNull()
  })

  it('given no slot content, when rendered, then no empty landmarks and no footer exist', () => {
    const { root } = renderWithSlots([])

    expectNoBanner(root)
    expect(root.querySelector('[role="navigation"]')).toBeNull()
    expect(root.querySelector('[aria-label]')).toBeNull()
    expect(root.querySelector('[role="contentinfo"]')).toBeNull()
    // Deliberate: while the footer slot group stays unmounted, consumers subscribing to
    // SLOT_GROUP_RESIZED events for onecx-shell-footer receive no events at all.
    expect(root.querySelector('footer')).toBeNull()
    expect(root.querySelector('[name="onecx-shell-footer"]')).toBeNull()
  })

  it('given footer slot group content, when rendered, then the footer is the only contentinfo', () => {
    const { root } = renderWithSlots(['onecx-shell-footer.end', 'onecx-shell-body-footer.start'])

    expect(root.querySelectorAll('footer')).toHaveLength(1)
    expect(query(root, 'footer').querySelector('[name="onecx-shell-footer"]')).not.toBeNull()
    expect(root.querySelector('[role="contentinfo"]')).toBeNull()
  })

  it('given all landmark slots filled, when rendered, then exactly one main landmark stays outside them', () => {
    const slots = ['onecx-shell-header.start', 'onecx-shell-body-start.start', 'onecx-shell-body-footer.start']

    const { root } = renderWithSlots(slots)

    const main = root.querySelectorAll('main, [role="main"]')
    expect(main).toHaveLength(1)
    expect(main[0].id).toBe('ocx_main_content')
    expectBanner(root)
    expect(root.querySelectorAll('[role="navigation"]')).toHaveLength(1)
    expect(root.querySelectorAll('[role="contentinfo"], footer')).toHaveLength(1)
    expect(main[0].contains(query(root, '[role="navigation"]'))).toBe(false)
    expect(main[0].contains(query(root, '[role="contentinfo"]'))).toBe(false)
  })

  it('given a viewport without slot content, when content appears, then the landmarks are added', () => {
    const { fixture, root } = renderWithSlots([])
    const slots = ['onecx-shell-header.center', 'onecx-shell-body-start.end', 'onecx-shell-body-footer.start']

    slotService().slotsWithContent$.next(slots)
    fixture.detectChanges()

    expectBanner(root)
    expect(query(root, '[role="navigation"]').getAttribute('aria-label')).toBe('Main navigation')
    expect(root.querySelectorAll('[role="contentinfo"]')).toHaveLength(1)
  })

  it('given a viewport with slot content, when the content disappears, then the landmarks are removed', () => {
    const slots = ['onecx-shell-header.center', 'onecx-shell-body-start.end', 'onecx-shell-body-footer.start']
    const { fixture, root } = renderWithSlots(slots)

    slotService().slotsWithContent$.next([])
    fixture.detectChanges()

    expectNoBanner(root)
    expect(root.querySelector('[role="navigation"]')).toBeNull()
    expect(root.querySelector('[aria-label="Main navigation"]')).toBeNull()
    expect(root.querySelector('[role="contentinfo"]')).toBeNull()
  })

  it('given footer slot group content, when the content disappears, then footer and slot group are removed', () => {
    const { fixture, root } = renderWithSlots(['onecx-shell-footer.end'])

    slotService().slotsWithContent$.next([])
    fixture.detectChanges()

    expect(root.querySelector('footer')).toBeNull()
    expect(root.querySelector('[name="onecx-shell-footer"]')).toBeNull()
  })

  it('given no theme, when rendered, then the extensions slot stays outside the main landmark', () => {
    const { root } = renderViewport()

    const slot = root.querySelector('ocx-slot[name="onecx-shell-extensions"]')

    expect(slot).not.toBeNull()
    expect(slot?.classList).toContain('extensions-slot')
    expect(slot?.hasAttribute('hidden')).toBe(false)
    expect(slot?.getAttribute('aria-hidden')).toBeNull()
    expect(slot?.closest('main')).toBeNull()
  })
})
