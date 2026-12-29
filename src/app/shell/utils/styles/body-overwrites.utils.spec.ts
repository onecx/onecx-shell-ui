import { POLYFILL_SCOPE_MODE } from '@onecx/angular-integration-interface'
import { dataOnecxDynamicContainerKey, dataStyleIdKey } from '@onecx/angular-utils'

import { updateStyleSheets } from 'src/scope-polyfill/polyfill'
import { ensureBodyChangesIncludeStyleData } from './body-overwrites.utils'
import { createWrapper, observeStyleDataWrapper } from './style-data.utils'

vi.mock('src/scope-polyfill/polyfill', () => ({
  updateStyleSheets: vi.fn(),
  createNodeList: (nodes: Node[]) => nodes
}))

function setStyleTrigger(styleId: string) {
  const trigger = document.createElement('div')
  trigger.dataset[dataStyleIdKey] = styleId
  document.body.append(trigger)
  globalThis.onecxTriggerElement = trigger
}

/** jsdom has no `CSSScopeRule`; its presence is how the browser signals native `@scope` support */
function setNativeScopeSupport(supported: boolean) {
  Reflect.deleteProperty(globalThis, 'CSSScopeRule')
  if (supported) Reflect.set(globalThis, 'CSSScopeRule', {})
}

function resetBodyOverwrites() {
  document.body.innerHTML = ''
  globalThis.onecxTriggerElement = null
  vi.restoreAllMocks()
  vi.mocked(updateStyleSheets).mockClear()
}

function cleanupBodyOverwrites() {
  Reflect.deleteProperty(document.body, 'appendChild')
  Reflect.deleteProperty(document.body, 'removeChild')
  setNativeScopeSupport(false)
}

function silenceWarnings() {
  return vi.spyOn(console, 'warn').mockImplementation(() => undefined)
}

function appendOverlay() {
  ensureBodyChangesIncludeStyleData(undefined)
  const overlay = document.createElement('div')
  overlay.classList.add('cdk-overlay-container')
  document.body.appendChild(overlay)
  return overlay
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
    const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect')

    document.body.removeChild(child)

    expect(wrapper.isConnected).toBe(false)
    expect(wrapper.contains(child)).toBe(true)
    expect(disconnect).toHaveBeenCalledTimes(1)
  })

  it('given a styled child and a styled trigger, when appended to body, then the wrapper has the child style', () => {
    setStyleTrigger('trigger|app')
    ensureBodyChangesIncludeStyleData(undefined)
    const child = document.createElement('main')
    child.dataset[dataStyleIdKey] = 'child|app'

    document.body.appendChild(child)

    const wrapper = child.parentElement

    expect(wrapper?.dataset[dataStyleIdKey]).toBe('child|app')
  })

  it('given no trigger, when a child is appended to body, then it is wrapped without style data and a warning is logged', () => {
    const warning = silenceWarnings()
    ensureBodyChangesIncludeStyleData(undefined)
    const child = document.createElement('main')

    const wrapper = document.body.appendChild(child) as HTMLElement

    expect(wrapper).not.toBe(child)
    expect(wrapper.dataset[dataStyleIdKey]).toBeUndefined()
    expect(child.parentElement).toBe(wrapper)
    expect(warning).toHaveBeenCalled()
  })
})

describe('body child bookkeeping', () => {
  beforeEach(resetBodyOverwrites)
  afterEach(cleanupBodyOverwrites)

  it('given a body child, when it is appended, then it is marked as appended by the overwrite', () => {
    silenceWarnings()
    ensureBodyChangesIncludeStyleData(undefined)
    const child = document.createElement('main')

    document.body.appendChild(child)

    expect(child).toHaveProperty('onecx.markers', ['overwriteAppendChild'])
  })

  it('given a child with a styled descendant, when it is appended to body, then style data is removed from the whole subtree', () => {
    setStyleTrigger('trigger|app')
    ensureBodyChangesIncludeStyleData(undefined)
    const child = document.createElement('main')
    const descendant = document.createElement('span')
    child.dataset[dataStyleIdKey] = 'child|app'
    descendant.dataset[dataStyleIdKey] = 'descendant|app'
    child.appendChild(descendant)

    document.body.appendChild(child)

    expect(child.dataset[dataStyleIdKey]).toBeUndefined()
    expect(descendant.dataset[dataStyleIdKey]).toBeUndefined()
  })
})

describe('body children that are not wrapped', () => {
  beforeEach(resetBodyOverwrites)
  afterEach(cleanupBodyOverwrites)

  it('given a text node, when it is appended to and removed from body, then it is never wrapped', () => {
    ensureBodyChangesIncludeStyleData(undefined)
    const text = document.createTextNode('text')

    document.body.appendChild(text)
    const parentAfterAppend = text.parentNode
    document.body.removeChild(text)

    expect(parentAfterAppend).toBe(document.body)
    expect(text.parentNode).toBeNull()
  })

  it('given a visually hidden CDK element, when it is appended to body, then it is not wrapped', () => {
    ensureBodyChangesIncludeStyleData(undefined)
    const hidden = document.createElement('div')
    hidden.classList.add('cdk-visually-hidden')

    document.body.appendChild(hidden)

    expect(hidden.parentElement).toBe(document.body)
  })

  it('given a OneCX dynamic container, when it is appended to body, then it is not wrapped', () => {
    ensureBodyChangesIncludeStyleData(undefined)
    const dynamic = document.createElement('div')
    dynamic.dataset[dataOnecxDynamicContainerKey] = ''

    document.body.appendChild(dynamic)

    expect(dynamic.parentElement).toBe(document.body)
  })
})

describe('Angular Material overlay container style data', () => {
  beforeEach(resetBodyOverwrites)
  afterEach(cleanupBodyOverwrites)

  it('given a styled child, when it is appended to the overlay, then its style data moves to the overlay', () => {
    const overlay = appendOverlay()
    const child = document.createElement('button')
    child.dataset[dataStyleIdKey] = 'overlay|app'

    overlay.appendChild(child)

    expect(overlay.dataset[dataStyleIdKey]).toBe('overlay|app')
    expect(child.dataset[dataStyleIdKey]).toBeUndefined()
  })

  it('given a styled trigger, when an unstyled child is appended to the overlay, then the overlay takes the trigger style data', () => {
    const overlay = appendOverlay()
    setStyleTrigger('trigger|app')
    const child = document.createElement('button')

    overlay.appendChild(child)

    expect(overlay.dataset[dataStyleIdKey]).toBe('trigger|app')
    expect(child.dataset[dataStyleIdKey]).toBeUndefined()
    expect(overlay.childElementCount).toBe(1)
  })

  it('given a styled child and a styled trigger, when appended to the overlay, then the overlay takes the child style', () => {
    const overlay = appendOverlay()
    setStyleTrigger('trigger|app')
    const child = document.createElement('button')
    child.dataset[dataStyleIdKey] = 'child|app'

    overlay.appendChild(child)

    expect(overlay.dataset[dataStyleIdKey]).toBe('child|app')
  })

  it('given a styled overlay and no style data source, when a child is appended, then the overlay keeps its style data', () => {
    silenceWarnings()
    const overlay = appendOverlay()
    overlay.dataset[dataStyleIdKey] = 'previous|app'
    const child = document.createElement('button')

    overlay.appendChild(child)

    expect(overlay.dataset[dataStyleIdKey]).toBe('previous|app')
    expect(child.dataset[dataStyleIdKey]).toBeUndefined()
  })

  it('given a child with a styled descendant, when it is appended to the overlay, then style data is removed from the whole subtree', () => {
    const overlay = appendOverlay()
    const child = document.createElement('div')
    const descendant = document.createElement('span')
    child.dataset[dataStyleIdKey] = 'overlay|app'
    descendant.dataset[dataStyleIdKey] = 'descendant|app'
    child.appendChild(descendant)

    overlay.appendChild(child)

    expect(descendant.dataset[dataStyleIdKey]).toBeUndefined()
  })

  it('given a child, when it is appended to the overlay, then it is marked as appended by the overwrite', () => {
    silenceWarnings()
    const overlay = appendOverlay()
    const child = document.createElement('button')

    overlay.appendChild(child)

    expect(child).toHaveProperty('onecx.markers', ['overwriteAppendChild'])
  })

  it('given an observed wrapper in the overlay, when it is removed from the overlay, then its observer is disconnected', () => {
    silenceWarnings()
    const overlay = appendOverlay()
    const wrapper = createWrapper()
    observeStyleDataWrapper(wrapper)
    overlay.appendChild(wrapper)
    const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect')

    overlay.removeChild(wrapper)

    expect(disconnect).toHaveBeenCalledTimes(1)
    expect(wrapper.isConnected).toBe(false)
  })

  it('given an overlay with an element and a text node, when both are removed, then the overlay is empty', () => {
    silenceWarnings()
    const overlay = appendOverlay()
    const child = document.createElement('button')
    const text = document.createTextNode('overlay text')
    overlay.appendChild(child)
    overlay.appendChild(text)

    overlay.removeChild(child)
    overlay.removeChild(text)

    expect(overlay.childNodes).toHaveLength(0)
  })
})

describe('precision polyfill updates', () => {
  beforeEach(resetBodyOverwrites)
  afterEach(cleanupBodyOverwrites)

  it('given no native scope support, when a child is appended in precision mode, then the style sheets are updated for its wrapper', () => {
    silenceWarnings()
    ensureBodyChangesIncludeStyleData(POLYFILL_SCOPE_MODE.PRECISION)

    const wrapper = document.body.appendChild(document.createElement('div'))

    expect(updateStyleSheets).toHaveBeenCalledWith([
      expect.objectContaining({ type: 'childList', target: document.body, addedNodes: [wrapper] })
    ])
  })

  it('given no precision mode, when a child is appended without scope support, then styles are not updated', () => {
    silenceWarnings()
    ensureBodyChangesIncludeStyleData(undefined)

    document.body.appendChild(document.createElement('div'))

    expect(updateStyleSheets).not.toHaveBeenCalled()
  })

  it('given native scope support, when a child is appended in precision mode, then the style sheets are not updated', () => {
    silenceWarnings()
    setNativeScopeSupport(true)
    ensureBodyChangesIncludeStyleData(POLYFILL_SCOPE_MODE.PRECISION)

    document.body.appendChild(document.createElement('div'))

    expect(updateStyleSheets).not.toHaveBeenCalled()
  })
})
