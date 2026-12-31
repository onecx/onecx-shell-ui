import { DynamicAppId } from '@onecx/angular-webcomponents'
import { markElement } from './style-data.utils'
import { getStyleDataOrIntermediateStyleData } from '@onecx/angular-utils/style'

export const MARKED_FOR_WRAPPING = 'markedForWrapping'
export const MARKED_AS_WRAPPED = 'markedAsWrapped'
/** The APP_ID of the shell. Its styles belong to no microfrontend. */
export const SHELL_APP_ID = 'onecx-shell'

// When creating style elements via Renderer from Angular Core, make sure to include the style id data in the style elements so when appending to the head we don't lose context of the current App
export function ensureAngularComponentStylesContainStyleId() {
  ;(document as any).createElementFromSharedStylesHost = createElementFromSharedStylesHost
}

function createElementFromSharedStylesHost(context: any, tagName: any, options?: any): HTMLElement {
  const el = document.createElement(tagName, options)
  const styleData = findStyleDataOfSharedStylesHost(context['this'])
  if (!styleData) {
    return el
  }
  el.dataset[MARKED_FOR_WRAPPING] = styleData.styleId
  markElement(el, 'ensureAngularComponentStylesContainStyleId')

  return el
}

function findStyleDataOfSharedStylesHost(sharedStylesHost: any) {
  const contextElementName = findAppElementName(sharedStylesHost)
  if (!contextElementName) {
    return undefined
  }
  const contextElement = document.getElementsByTagName(contextElementName)[0]
  if (!contextElement) {
    console.warn(
      `Expected to overwrite SharedStyleHost createElement method, but could not find context element for Angular component styles: ${contextElementName}`
    )
    return undefined
  }
  const styleData = getStyleDataOrIntermediateStyleData(contextElement)
  if (!styleData) {
    console.warn(
      `Expected to overwrite SharedStyleHost createElement method, but could not find style data for Angular component styles in context element: ${contextElementName}`
    )
  }
  return styleData
}

function findAppElementName(sharedStylesHost: any): string | undefined {
  if (!sharedStylesHost?.appId) {
    console.warn('Expected to overwrite SharedStyleHost createElement method, but no appId found on context.')
    return undefined
  }
  // The shell's styles are not scoped by this hook: nothing is misconfigured
  // bootstrapModule wraps the APP_ID in a DynamicAppId, so compare the value
  if (sharedStylesHost.appId.valueOf() === SHELL_APP_ID) {
    return undefined
  }
  const dynamicAppId = sharedStylesHost.appId as DynamicAppId
  if (!dynamicAppId.appElementName) {
    console.warn(
      'Expected to overwrite SharedStyleHost createElement method, but appId is not instance of DynamicAppId.'
    )
  }
  return dynamicAppId.appElementName
}
