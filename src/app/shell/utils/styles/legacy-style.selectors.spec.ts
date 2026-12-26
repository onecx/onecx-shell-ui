import {
  dataDynamicPortalLayoutStylesKey,
  dataNoPortalLayoutStylesAttribute,
  dataPortalLayoutStylesKey,
  dataStyleIdAttribute,
  dataStyleIsolationAttribute
} from '@onecx/angular-utils'

import { loadPortalLayoutStyles } from './legacy-style.utils'

const boundary = `to ([${dataStyleIsolationAttribute}])`
const staticScope = `@scope([${dataStyleIdAttribute}]:not([${dataNoPortalLayoutStylesAttribute}])) ${boundary}`
const dynamicScope = `@scope(body > :not([${dataNoPortalLayoutStylesAttribute}])) ${boundary}`

function enableNativeScopeSupport(): void {
  Object.defineProperty(globalThis, 'CSSScopeRule', { configurable: true, value: class {} })
}

function loadedStyles(): HTMLStyleElement[] {
  return Array.from(document.head.querySelectorAll('style'))
}

function loadedCss(): (string | undefined)[] {
  return loadedStyles().map((style) => style.textContent?.trim())
}

describe('loadPortalLayoutStyles', () => {
  beforeEach(() => {
    document.head.innerHTML = ''
    Reflect.deleteProperty(globalThis, 'CSSScopeRule')
  })

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'CSSScopeRule')
  })

  it('given native scope support, when styles are loaded, then static and body content are scoped', () => {
    enableNativeScopeSupport()

    loadPortalLayoutStyles(':root { --layout: 1; }')

    const [staticCss, dynamicCss] = loadedCss()
    expect(staticCss?.startsWith(staticScope)).toBe(true)
    expect(dynamicCss?.startsWith(dynamicScope)).toBe(true)
    expect(staticCss).toContain(':scope { --layout: 1; }')
    expect(dynamicCss).toContain(':scope { --layout: 1; }')
  })

  it('given no native scope support, when styles are loaded, then both use a supports fallback', () => {
    loadPortalLayoutStyles(':root { --layout: 2; }')

    const [staticCss, dynamicCss] = loadedCss()
    expect(staticCss?.startsWith(`@supports(${staticScope})`)).toBe(true)
    expect(dynamicCss?.startsWith(`@supports(${dynamicScope})`)).toBe(true)
    expect(staticCss).toContain(':scope { --layout: 2; }')
    expect(dynamicCss).toContain(':scope { --layout: 2; }')
  })

  it('given native scope support, when styles are loaded, then each style is marked with its kind', () => {
    enableNativeScopeSupport()

    loadPortalLayoutStyles('body {}')

    const [staticStyle, dynamicStyle] = loadedStyles()
    expect(staticStyle).toHaveProperty('onecx.markers', [dataPortalLayoutStylesKey])
    expect(dynamicStyle).toHaveProperty('onecx.markers', [dataDynamicPortalLayoutStylesKey])
    expect(staticStyle).not.toHaveProperty('onecxOriginalCss')
    expect(dynamicStyle).not.toHaveProperty('onecxOriginalCss')
  })

  it('given no native scope support, when styles are loaded, then each style is marked with its kind', () => {
    loadPortalLayoutStyles('body {}')

    const [staticStyle, dynamicStyle] = loadedStyles()
    expect(staticStyle).toHaveProperty('onecx.markers', [dataPortalLayoutStylesKey])
    expect(dynamicStyle).toHaveProperty('onecx.markers', [dataDynamicPortalLayoutStylesKey])
  })
})
