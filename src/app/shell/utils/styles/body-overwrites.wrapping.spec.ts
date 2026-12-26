import { POLYFILL_SCOPE_MODE } from '@onecx/angular-integration-interface'
import { dataStyleIdKey } from '@onecx/angular-utils'

import * as polyfill from 'src/scope-polyfill/polyfill'
import { ensureBodyChangesIncludeStyleData } from './body-overwrites.utils'

function styledElement(tagName: string, styleId: string): HTMLElement {
  const element = document.createElement(tagName)
  element.dataset[dataStyleIdKey] = styleId
  return element
}

function setStyleTrigger(styleId: string): void {
  const trigger = styledElement('div', styleId)
  document.body.append(trigger)
  globalThis.onecxTriggerElement = trigger
}

function appendOverlay(): HTMLElement {
  const overlay = document.createElement('div')
  overlay.classList.add('cdk-overlay-container')
  document.body.appendChild(overlay)
  return overlay
}

describe('body overwrites style data selection', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    globalThis.onecxTriggerElement = null
    Reflect.deleteProperty(globalThis, 'CSSScopeRule')
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    jest.restoreAllMocks()
    Reflect.deleteProperty(globalThis, 'CSSScopeRule')
    Reflect.deleteProperty(document.body, 'appendChild')
    Reflect.deleteProperty(document.body, 'removeChild')
  })

  it('given a styled child and a styled trigger, when appended to body, then the wrapper has the child style', () => {
    setStyleTrigger('trigger|app')
    ensureBodyChangesIncludeStyleData(undefined)

    const wrapper = document.body.appendChild(styledElement('main', 'child|app')) as HTMLElement

    expect(wrapper.dataset[dataStyleIdKey]).toBe('child|app')
  })

  it('given a styled child and a styled trigger, when appended to an overlay, then the overlay has the child style', () => {
    setStyleTrigger('trigger|app')
    ensureBodyChangesIncludeStyleData(undefined)
    const overlay = appendOverlay()

    overlay.appendChild(styledElement('button', 'child|app'))

    expect(overlay.dataset[dataStyleIdKey]).toBe('child|app')
  })

  it('given precision mode without scope support, when a child is appended, then styles are updated for its wrapper', () => {
    const update = jest.spyOn(polyfill, 'updateStyleSheets').mockImplementation(() => undefined)
    ensureBodyChangesIncludeStyleData(POLYFILL_SCOPE_MODE.PRECISION)

    const wrapper = document.body.appendChild(document.createElement('main'))

    const [[mutation]] = update.mock.calls[0]
    expect(mutation.type).toBe('childList')
    expect(mutation.target).toBe(document.body)
    expect(Array.from(mutation.addedNodes)).toEqual([wrapper])
  })

  it('given no precision mode and no scope support, when a child is appended, then styles are not updated', () => {
    const update = jest.spyOn(polyfill, 'updateStyleSheets').mockImplementation(() => undefined)
    ensureBodyChangesIncludeStyleData(undefined)

    document.body.appendChild(document.createElement('main'))

    expect(update).not.toHaveBeenCalled()
  })
})
