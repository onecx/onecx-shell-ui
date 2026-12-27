import { HttpClient } from '@angular/common/http'
import {
  dataNoPortalLayoutStylesAttribute,
  dataStyleIdAttribute,
  dataStyleIsolationAttribute,
  dataPortalLayoutStylesKey,
  dataDynamicPortalLayoutStylesKey,
  isCssScopeRuleSupported
} from '@onecx/angular-utils'
import { addStyleToHead, replaceRootWithScope } from '@onecx/angular-utils/style'
import { markElement } from './style-data.utils'
import { fetchRuntimeStyle } from './runtime-style.utils'

export async function fetchPortalLayoutStyles(http: HttpClient) {
  return await fetchRuntimeStyle(http, 'portal-layout-styles')
}

export function loadPortalLayoutStyles(css: string) {
  loadPortalLayoutStylesStyles(css)
  loadDynamicPortalLayoutStylesStyles(css)
}

function loadPortalLayoutStylesStyles(css: string) {
  if (isCssScopeRuleSupported()) {
    addMarkedStyleToHead(
      `
      @scope([${dataStyleIdAttribute}]:not([${dataNoPortalLayoutStylesAttribute}])) to ([${dataStyleIsolationAttribute}]) {
      ${replaceRootWithScope(css)}
    }
    `,
      dataPortalLayoutStylesKey
    )
  } else {
    const styleElement = addMarkedStyleToHead(
      `
      @supports(@scope([${dataStyleIdAttribute}]:not([${dataNoPortalLayoutStylesAttribute}])) to ([${dataStyleIsolationAttribute}])) {
          ${replaceRootWithScope(css)}
        }
        `,
      dataPortalLayoutStylesKey
    )
    ;(styleElement as any).onecxOriginalCss = css
  }
}

// This could be merged with loadPortalLayoutStylesStyles but its important to preserve functionality of PRECISION mode polyfill
// which most likely relies on the fact that the dynamic styles are in a separate style element
function loadDynamicPortalLayoutStylesStyles(css: string) {
  if (isCssScopeRuleSupported()) {
    addMarkedStyleToHead(
      `
      @scope(body > :not([${dataNoPortalLayoutStylesAttribute}])) to ([${dataStyleIsolationAttribute}]) {
      ${replaceRootWithScope(css)}
    }
      `,
      dataDynamicPortalLayoutStylesKey
    )
  } else {
    const styleElement = addMarkedStyleToHead(
      `
      @supports(@scope(body > :not([${dataNoPortalLayoutStylesAttribute}])) to ([${dataStyleIsolationAttribute}])) {
      ${replaceRootWithScope(css)}
    }
    `,
      dataDynamicPortalLayoutStylesKey
    )
    ;(styleElement as any).onecxOriginalCss = css
  }
}

function addMarkedStyleToHead(content: string, key: string) {
  const styleElement = addStyleToHead(content, { [key]: '' })
  markElement(styleElement, key)
  return styleElement
}
