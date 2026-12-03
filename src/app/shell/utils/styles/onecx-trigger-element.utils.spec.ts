import { Event as RouterEvent, NavigationEnd } from '@angular/router'
import { dataStyleIdKey } from '@onecx/angular-utils'
import { Subject } from 'rxjs'

import { getOnecxTriggerElement, initializeOnecxTriggerElementListener } from './onecx-trigger-element.utils'

describe('OneCX trigger element utilities', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    globalThis.onecxTriggerElement = null
  })

  it('given an interacted element is removed, when navigation ends, then its trigger reference is cleared', () => {
    const routerEvents = new Subject<RouterEvent>()
    initializeOnecxTriggerElementListener(routerEvents)
    const hovered = document.createElement('button')
    const focused = document.createElement('input')
    document.body.append(hovered, focused)
    hovered.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    focused.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))

    expect(globalThis.onecxTriggerElement).toBe(focused)
    expect(getOnecxTriggerElement()).toBe(focused)

    const body = document.createElement('div')
    body.className = 'onecx-body'
    const app = document.createElement('div')
    app.dataset[dataStyleIdKey] = 'fallback'
    body.appendChild(app)
    document.body.appendChild(body)
    focused.remove()
    routerEvents.next(new NavigationEnd(1, '/mfe', '/welcome'))

    expect(globalThis.onecxTriggerElement).toBeNull()
    expect(getOnecxTriggerElement()).toBe(app)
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
    const disconnectedTrigger = document.createElement('button')
    globalThis.onecxTriggerElement = disconnectedTrigger
    const body = document.createElement('div')
    body.className = 'onecx-body'
    const app = document.createElement('div')
    app.dataset[dataStyleIdKey] = 'fallback'
    body.appendChild(app)
    document.body.appendChild(body)

    expect(getOnecxTriggerElement()).toBe(app)
    expect(globalThis.onecxTriggerElement).toBeNull()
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
