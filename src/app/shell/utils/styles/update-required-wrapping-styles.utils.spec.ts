import { dataStyleIdAttribute, dataStyleIsolationAttribute } from '@onecx/angular-utils'

import { MARKED_AS_WRAPPED, MARKED_FOR_WRAPPING } from './shared-styles-host-overwrites.utils'
import { updateRequiredWrappingStyles } from './update-required-wrapping-styles.utils'

const scopeRule = `@scope([${dataStyleIdAttribute}="app"]) to ([${dataStyleIsolationAttribute}])`

function createStyle(css: string): HTMLStyleElement {
  const style = document.createElement('style')
  style.textContent = css
  return style
}

function createMarkedStyle(css: string): HTMLStyleElement {
  const style = createStyle(css)
  style.dataset[MARKED_FOR_WRAPPING] = 'app'
  return style
}

function addToHead(...nodes: Node[]): MutationRecord[] {
  const observer = new MutationObserver(() => undefined)
  observer.observe(document.head, { childList: true })
  nodes.forEach((node) => document.head.appendChild(node))
  const records = observer.takeRecords()
  observer.disconnect()
  return records
}

function enableNativeScopeSupport(): void {
  Object.defineProperty(globalThis, 'CSSScopeRule', { configurable: true, value: class {} })
}

function headStyle(): HTMLStyleElement | null {
  return document.head.querySelector('style')
}

describe('updateRequiredWrappingStyles', () => {
  beforeEach(() => {
    document.head.innerHTML = ''
    Reflect.deleteProperty(globalThis, 'CSSScopeRule')
  })

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'CSSScopeRule')
  })

  it('given an added element that is not a style, when processed, then it is left untouched', () => {
    const div = document.createElement('div')
    div.dataset[MARKED_FOR_WRAPPING] = 'app'
    div.textContent = 'body {}'

    updateRequiredWrappingStyles(addToHead(div))

    expect(headStyle()).toBeNull()
    expect(div.dataset[MARKED_FOR_WRAPPING]).toBe('app')
    expect(div.dataset[MARKED_AS_WRAPPED]).toBeUndefined()
  })

  it('given a style not marked for wrapping, when processed, then it is left untouched', () => {
    const style = createStyle('body {}')

    updateRequiredWrappingStyles(addToHead(style))

    expect(headStyle()).toBe(style)
    expect(style.textContent).toBe('body {}')
    expect(style.dataset[MARKED_AS_WRAPPED]).toBeUndefined()
  })

  it('given an empty marked style, when processed, then it is only marked as wrapped', () => {
    const style = createMarkedStyle('')

    updateRequiredWrappingStyles(addToHead(style))

    expect(style.dataset[MARKED_AS_WRAPPED]).toBe('')
    expect(style.dataset[MARKED_FOR_WRAPPING]).toBeUndefined()
  })

  it('given a marked Angular component style, when processed, then it is marked as wrapped and kept', () => {
    const style = createMarkedStyle('[_nghost-app] {}')

    updateRequiredWrappingStyles(addToHead(style))

    expect(headStyle()).toBe(style)
    expect(style.textContent).toBe('[_nghost-app] {}')
    expect(style.dataset[MARKED_AS_WRAPPED]).toBe('')
  })

  it('given a style already marked as wrapped, when processed, then the wrapping marker is removed', () => {
    const style = createMarkedStyle('body {}')
    style.dataset[MARKED_AS_WRAPPED] = ''

    updateRequiredWrappingStyles(addToHead(style))

    expect(headStyle()).toBe(style)
    expect(style.textContent).toBe('body {}')
    expect(style.dataset[MARKED_FOR_WRAPPING]).toBeUndefined()
  })

  it('given a marked style reported twice in one batch, when processed, then it is kept as wrapped', () => {
    const style = createMarkedStyle('[_nghost-app] {}')

    updateRequiredWrappingStyles(addToHead(style, style))

    expect(style.textContent).toBe('[_nghost-app] {}')
    expect(style.dataset[MARKED_AS_WRAPPED]).toBe('')
    expect(style.dataset[MARKED_FOR_WRAPPING]).toBeUndefined()
  })

  it('given native scope support, when an unscoped style is processed, then the same element is scoped', () => {
    enableNativeScopeSupport()
    const style = createMarkedStyle('html, :root { color: red; }')

    updateRequiredWrappingStyles(addToHead(style))

    expect(headStyle()).toBe(style)
    expect(headStyle()?.textContent?.trim().startsWith(scopeRule)).toBe(true)
    expect(headStyle()?.textContent).toContain(':scope, :scope { color: red; }')
  })

  it('given a style with data attributes, when it is wrapped, then it keeps them', () => {
    enableNativeScopeSupport()
    const style = createMarkedStyle('body {}')
    style.dataset['source'] = 'test'

    updateRequiredWrappingStyles(addToHead(style))

    expect(headStyle()?.dataset['source']).toBe('test')
    expect(headStyle()?.dataset[MARKED_AS_WRAPPED]).toBe('')
    expect(headStyle()?.dataset[MARKED_FOR_WRAPPING]).toBeUndefined()
  })

  it('given no native scope support, when an unscoped style is processed, then a supports fallback is used', () => {
    const style = createMarkedStyle('html { color: blue; }')

    updateRequiredWrappingStyles(addToHead(style))

    expect(headStyle()?.textContent?.trim().startsWith(`@supports(${scopeRule})`)).toBe(true)
    expect(headStyle()?.textContent).toContain(':scope { color: blue; }')
    expect(headStyle()).toHaveProperty('onecxOriginalCss', 'html { color: blue; }')
  })

  it('given native scope support and an already scoped style, when processed, then it is not wrapped again', () => {
    enableNativeScopeSupport()
    const style = createMarkedStyle(`${scopeRule} {}`)

    updateRequiredWrappingStyles(addToHead(style))

    expect(headStyle()).toBe(style)
    expect(style.textContent).toBe(`${scopeRule} {}`)
    expect(style.dataset[MARKED_AS_WRAPPED]).toBe('')
  })

  it('given no native scope support and an already wrapped style, when processed, then it is not wrapped again', () => {
    const style = createMarkedStyle(`@supports(${scopeRule}) {}`)

    updateRequiredWrappingStyles(addToHead(style))

    expect(headStyle()).toBe(style)
    expect(style.textContent).toBe(`@supports(${scopeRule}) {}`)
    expect(style.dataset[MARKED_AS_WRAPPED]).toBe('')
  })
})
