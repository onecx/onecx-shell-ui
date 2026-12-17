import { Event as RouterEvent, NavigationEnd, NavigationStart } from '@angular/router'
import { dataStyleIdKey } from '@onecx/angular-utils'
import { Subject } from 'rxjs'

import { getOnecxTriggerElement, initializeOnecxTriggerElementListener } from './onecx-trigger-element.utils'

function createFallbackApp(styleId: string): HTMLDivElement {
  const body = document.createElement('div')
  body.className = 'onecx-body'
  const app = document.createElement('div')
  app.dataset[dataStyleIdKey] = styleId
  body.appendChild(app)
  document.body.appendChild(body)
  return app
}

describe('initializeOnecxTriggerElementListener', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    globalThis.onecxTriggerElement = null
  })

  it('given hover and focus events, when dispatched on connected elements, then the latest target is stored as trigger', () => {
    const routerEvents = new Subject<RouterEvent>()
    initializeOnecxTriggerElementListener(routerEvents)
    const hovered = document.createElement('button')
    const focused = document.createElement('input')
    document.body.append(hovered, focused)

    hovered.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    focused.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))

    expect(getOnecxTriggerElement()).toBe(focused)
  })

  it('given an interacted element is removed, when navigation ends, then its trigger reference is cleared', () => {
    const warning = jest.spyOn(console, 'warn').mockImplementation()
    const routerEvents = new Subject<RouterEvent>()
    initializeOnecxTriggerElementListener(routerEvents)
    const focused = document.createElement('input')
    document.body.appendChild(focused)
    focused.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    const app = createFallbackApp('fallback')

    focused.remove()
    routerEvents.next(new NavigationEnd(1, '/mfe', '/welcome'))

    expect(globalThis.onecxTriggerElement).toBeNull()
    expect(getOnecxTriggerElement()).toBe(app)
    warning.mockRestore()
  })

  it('given a disconnected trigger, when a non-NavigationEnd router event occurs, then the trigger reference is kept', () => {
    const routerEvents = new Subject<RouterEvent>()
    initializeOnecxTriggerElementListener(routerEvents)
    const disconnectedTrigger = document.createElement('button')
    globalThis.onecxTriggerElement = disconnectedTrigger

    routerEvents.next(new NavigationStart(1, '/welcome'))

    expect(globalThis.onecxTriggerElement).toBe(disconnectedTrigger)
  })

  it('given a connected trigger, when navigation ends, then the trigger reference is kept', () => {
    const routerEvents = new Subject<RouterEvent>()
    initializeOnecxTriggerElementListener(routerEvents)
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
    const warning = jest.spyOn(console, 'warn').mockImplementation()

    expect(getOnecxTriggerElement()).toBeNull()
    expect(warning).toHaveBeenCalledWith(
      'OneCX Trigger Element is null, will fallback to app trigger element as content source.'
    )
    expect(warning).toHaveBeenCalledWith('OneCX Body Element not found. Could not create fallback trigger element.')
    warning.mockRestore()
  })

  it('given the trigger is disconnected, when requested, then the connected app is used as fallback', () => {
    const warning = jest.spyOn(console, 'warn').mockImplementation()
    globalThis.onecxTriggerElement = document.createElement('button')
    const app = createFallbackApp('fallback')

    expect(getOnecxTriggerElement()).toBe(app)
    expect(globalThis.onecxTriggerElement).toBeNull()
    warning.mockRestore()
  })

  it('returns null if the body contains no styled app and uses the first styled app otherwise', () => {
    const warning = jest.spyOn(console, 'warn').mockImplementation()
    const body = document.createElement('div')
    body.className = 'onecx-body'
    document.body.appendChild(body)

    expect(getOnecxTriggerElement()).toBeNull()
    expect(warning).toHaveBeenCalledWith(
      'No element with data-style-id found inside OneCX Body. Could not create fallback trigger element.'
    )

    const app = document.createElement('div')
    app.dataset[dataStyleIdKey] = 'app'
    body.appendChild(app)
    expect(getOnecxTriggerElement()).toBe(app)
    warning.mockRestore()
  })
})
