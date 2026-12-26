import { HttpClient, HttpRequest, HttpResponse } from '@angular/common/http'
import { dataStyleIdAttribute, dataStyleIsolationAttribute, shellScopeId } from '@onecx/angular-utils'
import { of } from 'rxjs'

import { fetchShellStyles, loadShellStyles } from './shell-styles.utils'

const scopeRule = `@scope([${dataStyleIdAttribute}="${shellScopeId}"]) to ([${dataStyleIsolationAttribute}])`

function createHttpServing(files: Record<string, unknown>): HttpClient {
  return new HttpClient({
    handle: (request: HttpRequest<unknown>) => of(new HttpResponse({ body: files[`${request.method} ${request.url}`] }))
  })
}

function enableNativeScopeSupport(): void {
  Object.defineProperty(globalThis, 'CSSScopeRule', { configurable: true, value: class {} })
}

function loadedStyle(): HTMLStyleElement | null {
  return document.head.querySelector('style')
}

describe('shell styles utils', () => {
  beforeEach(() => {
    document.head.innerHTML = ''
    Reflect.deleteProperty(globalThis, 'CSSScopeRule')
  })

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'CSSScopeRule')
  })

  it('given a hashed shell stylesheet, when the shell styles are fetched, then its text is returned', async () => {
    const http = createHttpServing({
      'GET ./style-manifest.json': { 'shell-styles': 'shell-styles.123abc.css' },
      'GET ./shell-styles.123abc.css': 'body { color: red; }'
    })

    await expect(fetchShellStyles(http)).resolves.toBe('body { color: red; }')
  })

  it('given native scope support, when shell styles are loaded, then they are scoped to the shell', () => {
    enableNativeScopeSupport()

    loadShellStyles(':root { --color: red; }')

    expect(loadedStyle()?.textContent?.trim().startsWith(scopeRule)).toBe(true)
    expect(loadedStyle()?.textContent).toContain(':scope { --color: red; }')
    expect(loadedStyle()).not.toHaveProperty('onecxOriginalCss')
  })

  it('given no native scope support, when shell styles are loaded, then a supports fallback is used', () => {
    loadShellStyles(':root { --color: blue; }')

    expect(loadedStyle()?.textContent?.trim().startsWith(`@supports (${scopeRule})`)).toBe(true)
    expect(loadedStyle()?.textContent).toContain(':scope { --color: blue; }')
    expect(loadedStyle()).toHaveProperty('onecxOriginalCss', ':root { --color: blue; }')
  })

  it('given native scope support, when shell styles are loaded, then the style is marked as shell style', () => {
    enableNativeScopeSupport()

    loadShellStyles('body {}')

    expect(loadedStyle()?.dataset['shellStylesStyles']).toBe('')
    expect(loadedStyle()).toHaveProperty('onecx.markers', ['shellStylesStyles'])
  })

  it('given no native scope support, when shell styles are loaded, then the style is marked as shell style', () => {
    loadShellStyles('body {}')

    expect(loadedStyle()?.dataset['shellStylesStyles']).toBe('')
    expect(loadedStyle()).toHaveProperty('onecx.markers', ['shellStylesStyles'])
  })
})
