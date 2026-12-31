import { Event as RouterEvent, NavigationEnd, NavigationStart } from '@angular/router'
import { dataStyleIdKey } from '@onecx/angular-utils'
import { Subject } from 'rxjs'

import { getOnecxTriggerElement, initializeOnecxTriggerElementListener } from './onecx-trigger-element.utils'

function createFallbackApp(): HTMLDivElement {
  const body = document.createElement('div')
  body.className = 'onecx-body'
  const app = document.createElement('div')
  app.dataset[dataStyleIdKey] = 'fallback'
  body.appendChild(app)
  document.body.appendChild(body)
  return app
}

function setupTriggerListener(): Subject<RouterEvent> {
  const routerEvents = new Subject<RouterEvent>()
  initializeOnecxTriggerElementListener(routerEvents)
  return routerEvents
}

describe('initializeOnecxTriggerElementListener', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    globalThis.onecxTriggerElement = null
  })

  it.each([new MouseEvent('mouseover', { bubbles: true }), new FocusEvent('focusin', { bubbles: true })])(
    'given an element, when it receives $type, then it is the trigger element',
    (event) => {
      setupTriggerListener()
      const element = document.createElement('button')
      document.body.append(element)

      element.dispatchEvent(event)

      expect(getOnecxTriggerElement()).toBe(element)
    }
  )

  it('given a hovered and then focused element, when requested, then the latest one is the trigger element', () => {
    setupTriggerListener()
    const hovered = document.createElement('button')
    const focused = document.createElement('input')
    document.body.append(hovered, focused)

    hovered.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    focused.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))

    expect(getOnecxTriggerElement()).toBe(focused)
  })

  it('given an interacted element is removed, when navigation ends, then its trigger reference is cleared', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const routerEvents = setupTriggerListener()
    const focused = document.createElement('input')
    document.body.appendChild(focused)
    focused.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    const app = createFallbackApp()

    focused.remove()
    routerEvents.next(new NavigationEnd(1, '/mfe', '/welcome'))

    expect(globalThis.onecxTriggerElement).toBeNull()
    expect(getOnecxTriggerElement()).toBe(app)
    warning.mockRestore()
  })

  it('given a disconnected trigger, when a non-NavigationEnd router event occurs, then the trigger reference is kept', () => {
    const routerEvents = setupTriggerListener()
    const disconnectedTrigger = document.createElement('button')
    globalThis.onecxTriggerElement = disconnectedTrigger

    routerEvents.next(new NavigationStart(1, '/welcome'))

    expect(globalThis.onecxTriggerElement).toBe(disconnectedTrigger)
  })

  it('given a connected trigger, when navigation ends, then the trigger reference is kept', () => {
    const routerEvents = setupTriggerListener()
    const connectedTrigger = document.createElement('button')
    document.body.appendChild(connectedTrigger)
    globalThis.onecxTriggerElement = connectedTrigger

    routerEvents.next(new NavigationEnd(1, '/mfe', '/welcome'))

    expect(getOnecxTriggerElement()).toBe(connectedTrigger)
  })
})

describe('getOnecxTriggerElement', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    globalThis.onecxTriggerElement = null
  })

  it('returns null with a warning if the body container is absent', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    expect(getOnecxTriggerElement()).toBeNull()
    expect(warning).toHaveBeenCalledWith(
      'OneCX Trigger Element is null, will fallback to app trigger element as content source.'
    )
    expect(warning).toHaveBeenCalledWith('OneCX Body Element not found. Could not create fallback trigger element.')
    warning.mockRestore()
  })

  it('given the trigger is disconnected, when requested, then the connected app is used as fallback', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    globalThis.onecxTriggerElement = document.createElement('button')
    const app = createFallbackApp()

    expect(getOnecxTriggerElement()).toBe(app)
    expect(globalThis.onecxTriggerElement).toBeNull()
    warning.mockRestore()
  })

  it('given no interaction yet, when requested, then the first styled app is used', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    delete (globalThis as { onecxTriggerElement?: EventTarget | null }).onecxTriggerElement
    const app = createFallbackApp()

    expect(getOnecxTriggerElement()).toBe(app)
  })

  it('given a body without a styled app, when requested, then null is returned with a warning', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const body = document.createElement('div')
    body.className = 'onecx-body'
    document.body.appendChild(body)

    expect(getOnecxTriggerElement()).toBeNull()
    expect(warning).toHaveBeenCalledWith(
      'No element with data-style-id found inside OneCX Body. Could not create fallback trigger element.'
    )
  })
})
