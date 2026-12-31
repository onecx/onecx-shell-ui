import { dataStyleIdKey } from '@onecx/angular-utils'

import { ensureBodyChangesIncludeStyleData } from './body-overwrites.utils'
import { createOverlayContainer, createStyledElement, resetBody, restoreBody } from './body-overwrites.fixtures'

function appendToPatchedBody() {
  ensureBodyChangesIncludeStyleData(undefined)
  const child = createStyledElement('product|app')
  document.body.appendChild(child)
  return child
}

describe('DOM contract of the patched body', () => {
  beforeEach(resetBody)
  afterEach(restoreBody)

  it('given a patched body, when a child is appended, then the child is returned', () => {
    ensureBodyChangesIncludeStyleData(undefined)
    const child = document.createElement('div')

    const result = document.body.appendChild(child)

    expect(result).toBe(child)
  })

  it('given a wrapped child, when an element is inserted before it, then it precedes it and keeps its style data', () => {
    const existing = appendToPatchedBody()
    const added = createStyledElement('other|app')

    const result = document.body.insertBefore(added, existing)

    expect(result).toBe(added)
    expect(added.parentElement?.nextElementSibling).toBe(existing.parentElement)
    expect(added.parentElement?.dataset[dataStyleIdKey]).toBe('other|app')
  })

  it('given a wrapped child, when it is moved before another one, then it keeps its style data', async () => {
    const first = appendToPatchedBody()
    const second = createStyledElement('other|app')
    document.body.appendChild(second)

    document.body.insertBefore(second, first)
    await Promise.resolve()

    expect(second.parentElement?.dataset[dataStyleIdKey]).toBe('other|app')
    expect(document.body.children).toHaveLength(2)
  })

  it('given a patched body, when an element is inserted without reference, then it is appended', () => {
    const existing = appendToPatchedBody()
    const added = document.createElement('div')

    document.body.insertBefore(added, null)

    expect(document.body.lastElementChild).toBe(added.parentElement)
    expect(existing.isConnected).toBe(true)
  })

  it('given a wrapped child, when it is replaced, then the old child is returned and detached', () => {
    const existing = appendToPatchedBody()
    const replacement = createStyledElement('other|app')

    const result = document.body.replaceChild(replacement, existing)

    expect(result).toBe(existing)
    expect(existing.isConnected).toBe(false)
    expect(replacement.parentElement?.dataset[dataStyleIdKey]).toBe('other|app')
    expect(document.body.children).toHaveLength(1)
  })

  it('given a replaced child, when its old wrapper is emptied later, then the wrapper is left alone', async () => {
    const existing = appendToPatchedBody()
    const oldWrapper = existing.parentElement as HTMLElement
    document.body.replaceChild(createStyledElement('other|app'), existing)
    document.documentElement.appendChild(oldWrapper)

    existing.remove()
    await Promise.resolve()

    expect(oldWrapper.isConnected).toBe(true)
    oldWrapper.remove()
  })

  it('given a black listed element, when it is inserted before a wrapped child, then it is not wrapped', () => {
    const existing = appendToPatchedBody()
    const container = createOverlayContainer()

    document.body.insertBefore(container, existing)

    expect(container.parentElement).toBe(document.body)
    expect(document.body.firstElementChild).toBe(container)
  })

  it('given an unwrapped text node, when it is replaced, then the replacement takes its place', () => {
    ensureBodyChangesIncludeStyleData(undefined)
    const text = document.createTextNode('old')
    document.body.appendChild(text)

    document.body.replaceChild(document.createTextNode('new'), text)

    expect(document.body.textContent).toBe('new')
  })
})
