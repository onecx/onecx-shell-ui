import { HttpClient } from '@angular/common/http'
import {
  dataStyleIdAttribute,
  dataStyleIsolationAttribute,
  isCssScopeRuleSupported,
  shellScopeId
} from '@onecx/angular-utils'
import { addStyleToHead, replaceRootWithScope } from '@onecx/angular-utils/style'
import { markElement } from './style-data.utils'
import { fetchRuntimeStyle } from './runtime-style.utils'

export async function fetchShellStyles(http: HttpClient) {
  return await fetchRuntimeStyle(http, 'shell-styles')
}

export function loadShellStyles(css: string) {
  if (isCssScopeRuleSupported()) {
    addMarkedShellStyle(
      `
      @scope([${dataStyleIdAttribute}="${shellScopeId}"]) to ([${dataStyleIsolationAttribute}]) {
          ${replaceRootWithScope(css)}
        }
      `
    )
  } else {
    const styleElement = addMarkedShellStyle(
      `
      @supports (@scope([${dataStyleIdAttribute}="${shellScopeId}"]) to ([${dataStyleIsolationAttribute}])) {
          ${replaceRootWithScope(css)}
          }
      `
    )
    ;(styleElement as any).onecxOriginalCss = css
  }
}

function addMarkedShellStyle(content: string) {
  const styleElement = addStyleToHead(content, { shellStylesStyles: '' })
  markElement(styleElement, 'shellStylesStyles')
  return styleElement
}
