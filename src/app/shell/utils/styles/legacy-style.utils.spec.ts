import { HttpClient, HttpRequest, HttpResponse } from '@angular/common/http'
import { of } from 'rxjs'

import { dataDynamicPortalLayoutStylesKey, dataPortalLayoutStylesKey } from '@onecx/angular-utils'

import { fetchPortalLayoutStyles, loadPortalLayoutStyles } from './legacy-style.utils'

type StyleWithOriginalCss = HTMLStyleElement & { onecxOriginalCss?: string }

const css = ':root { --layout: 1; }'

/** jsdom has no `CSSScopeRule`; its presence is how the browser signals native `@scope` support */
function setNativeScopeSupport(supported: boolean) {
  Reflect.deleteProperty(globalThis, 'CSSScopeRule')
  if (supported) Reflect.set(globalThis, 'CSSScopeRule', {})
}

function headStyles() {
  return Array.from(document.head.querySelectorAll('style')) as StyleWithOriginalCss[]
}

describe('legacy style utils', () => {
  beforeEach(() => {
    document.head.innerHTML = ''
  })

  afterEach(() => setNativeScopeSupport(false))

  it('given a style manifest, when the portal layout styles are fetched, then the emitted stylesheet is returned as text', async () => {
    const handle = jest.fn((request: HttpRequest<unknown>) => {
      const manifest = { 'portal-layout-styles': 'portal-layout-styles.456def.css' }
      const body = request.url === './style-manifest.json' ? manifest : 'body { color: red; }'
      return of(new HttpResponse({ body }))
    })

    await expect(fetchPortalLayoutStyles(new HttpClient({ handle }))).resolves.toContain('color: red')
    expect(handle).toHaveBeenCalledWith(
      expect.objectContaining({ url: './portal-layout-styles.456def.css', responseType: 'text' })
    )
  })

  it('given native scope support, when portal layout styles are loaded, then static and dynamic scoped styles are added', () => {
    setNativeScopeSupport(true)

    loadPortalLayoutStyles(css)

    const [staticStyle, dynamicStyle] = headStyles()
    expect(headStyles()).toHaveLength(2)
    expect(staticStyle.dataset[dataPortalLayoutStylesKey]).toBe('')
    expect(dynamicStyle.dataset[dataDynamicPortalLayoutStylesKey]).toBe('')
    expect(staticStyle.textContent).toContain('@scope')
    expect(dynamicStyle.textContent).toContain('@scope')
    expect(staticStyle.textContent).not.toContain('@supports')
    expect(dynamicStyle.textContent).not.toContain('@supports')
  })

  it('given no native scope support, when portal layout styles are loaded, then styles keep the original css for the polyfill', () => {
    setNativeScopeSupport(false)

    loadPortalLayoutStyles(css)

    const [staticStyle, dynamicStyle] = headStyles()
    expect(headStyles()).toHaveLength(2)
    expect(staticStyle.textContent).toContain('@supports')
    expect(dynamicStyle.textContent).toContain('@supports')
    expect(headStyles().map((style) => style.onecxOriginalCss)).toEqual([css, css])
  })
})
