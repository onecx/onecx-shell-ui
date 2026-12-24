import { POLYFILL_SCOPE_MODE } from '@onecx/angular-integration-interface'
import { dataOnecxDynamicContainerKey, dataStyleIdKey } from '@onecx/angular-utils'
import { isCssScopeRuleSupported } from '@onecx/angular-utils'

import * as polyfill from 'src/scope-polyfill/polyfill'
import { ensureBodyChangesIncludeStyleData } from './body-overwrites.utils'

jest.mock('@onecx/angular-utils', () => {
  const actual = jest.requireActual('@onecx/angular-utils')
  return { ...actual, isCssScopeRuleSupported: jest.fn() }
})

function setStyleTrigger(styleId: string) {
  const trigger = document.createElement('div')
  trigger.dataset[dataStyleIdKey] = styleId
  document.body.append(trigger)
  globalThis.onecxTriggerElement = trigger
}

function resetBodyOverwrites() {
  document.body.innerHTML = ''
  globalThis.onecxTriggerElement = null
  jest.restoreAllMocks()
}

function cleanupBodyOverwrites() {
  Reflect.deleteProperty(document.body, 'appendChild')
  Reflect.deleteProperty(document.body, 'removeChild')
}

describe('body style wrapper lifecycle', () => {
  beforeEach(resetBodyOverwrites)
  afterEach(cleanupBodyOverwrites)

  it('given a styled trigger, when a child is appended to body, then it is wrapped with inherited style data', () => {
    setStyleTrigger('shell|app')
    ensureBodyChangesIncludeStyleData(undefined)
    const child = document.createElement('main')

    document.body.appendChild(child)

    const wrapper = child.parentElement as HTMLElement
    expect(wrapper.dataset[dataStyleIdKey]).toBe('shell|app')
    expect(wrapper.firstElementChild).toBe(child)
    expect(child.dataset[dataStyleIdKey]).toBeUndefined()
  })

  it('given a wrapped body child, when the child is removed from body, then the wrapper is removed and its observer is disconnected', () => {
    setStyleTrigger('shell|app')
    ensureBodyChangesIncludeStyleData(undefined)
    const child = document.createElement('main')
    document.body.appendChild(child)
    const wrapper = child.parentElement as HTMLElement
    const disconnect = jest.spyOn(MutationObserver.prototype, 'disconnect')

    document.body.removeChild(child)

    expect(wrapper.isConnected).toBe(false)
    expect(wrapper.contains(child)).toBe(true)
    expect(disconnect).toHaveBeenCalledTimes(1)
  })
})

describe('body style data overwrites', () => {
  beforeEach(resetBodyOverwrites)
  afterEach(cleanupBodyOverwrites)

  it('leaves text and blacklisted body children unwrapped', () => {
    ensureBodyChangesIncludeStyleData(undefined)
    const text = document.createTextNode('text')
    const hidden = document.createElement('div')
    hidden.classList.add('cdk-visually-hidden')
    const dynamic = document.createElement('div')
    dynamic.dataset[dataOnecxDynamicContainerKey] = ''

    document.body.appendChild(text)
    document.body.appendChild(hidden)
    document.body.appendChild(dynamic)

    expect(document.body.childNodes).toContain(text)
    expect(hidden.parentElement).toBe(document.body)
    expect(dynamic.parentElement).toBe(document.body)
    document.body.removeChild(text)
    expect(text.parentNode).toBeNull()
  })

  it('wraps an unstyled child without inheriting style data when no trigger exists', () => {
    const warning = jest.spyOn(console, 'warn').mockImplementation()
    ensureBodyChangesIncludeStyleData(undefined)
    const child = document.createElement('main')

    const wrapper = document.body.appendChild(child) as HTMLElement

    expect(wrapper).not.toBe(child)
    expect(wrapper.dataset[dataStyleIdKey]).toBeUndefined()
    expect(child.parentElement).toBe(wrapper)
    expect(warning).toHaveBeenCalled()
    document.body.removeChild(child)
    warning.mockRestore()
  })

  it('moves child style data to Angular Material overlays', () => {
    const warning = jest.spyOn(console, 'warn').mockImplementation()
    ensureBodyChangesIncludeStyleData(undefined)
    const overlay = document.createElement('div')
    overlay.classList.add('cdk-overlay-container')
    document.body.appendChild(overlay)
    const child = document.createElement('button')
    child.dataset[dataStyleIdKey] = 'overlay|app'

    overlay.appendChild(child)

    expect(overlay.dataset[dataStyleIdKey]).toBe('overlay|app')
    expect(child.dataset[dataStyleIdKey]).toBeUndefined()
    overlay.removeChild(child)

    setStyleTrigger('trigger|app')
    const unstyledChild = document.createElement('button')
    overlay.appendChild(unstyledChild)
    expect(overlay.dataset[dataStyleIdKey]).toBe('trigger|app')
    expect(unstyledChild.dataset[dataStyleIdKey]).toBeUndefined()
    expect(overlay.childElementCount).toBe(1)
    overlay.removeChild(unstyledChild)

    globalThis.onecxTriggerElement = null
    const childWithoutStyleData = document.createElement('button')
    overlay.appendChild(childWithoutStyleData)
    expect(overlay.dataset[dataStyleIdKey]).toBe('trigger|app')
    expect(childWithoutStyleData.dataset[dataStyleIdKey]).toBeUndefined()
    overlay.removeChild(childWithoutStyleData)

    const text = document.createTextNode('overlay text')
    overlay.appendChild(text)
    expect(overlay.childNodes).toContain(text)
    overlay.removeChild(text)
    expect(overlay.childElementCount).toBe(0)
    warning.mockRestore()
  })

  it('updates precision polyfill styles only when native scope rules are unavailable', () => {
    const supported = jest.mocked(isCssScopeRuleSupported)
    const update = jest.spyOn(polyfill, 'updateStyleSheets').mockImplementation()
    supported.mockReturnValue(false)
    ensureBodyChangesIncludeStyleData(POLYFILL_SCOPE_MODE.PRECISION)
    document.body.appendChild(document.createElement('div'))
    expect(update).toHaveBeenCalledTimes(1)

    Reflect.deleteProperty(document.body, 'appendChild')
    Reflect.deleteProperty(document.body, 'removeChild')
    update.mockClear()
    supported.mockReturnValue(true)
    ensureBodyChangesIncludeStyleData(POLYFILL_SCOPE_MODE.PRECISION)
    document.body.appendChild(document.createElement('div'))
    expect(update).not.toHaveBeenCalled()
  })
})
