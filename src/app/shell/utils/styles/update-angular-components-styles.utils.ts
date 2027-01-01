import { dataNoPortalLayoutStylesKey, dataStyleIdKey, replaceOptimusPrefix } from '@onecx/angular-utils'

/**
 * Updates styles of Angular components added to the document head.
 *
 * Affects only styles that:
 * - are Angular component styles (contain "_nghost" attribute).
 * - have styleId defined.
 * - do not have noPortalLayoutStyles defined.
 * - require PrimeNg prefix replacement.
 * @param mutationList
 */
export function updateAngularComponentsStyles(mutationList: MutationRecord[]) {
  const addedNodes = mutationList.flatMap((mutation) => Array.from(mutation.addedNodes))

  addedNodes.forEach((node) => {
    const css = node.textContent
    if (!css?.includes('[_nghost')) {
      return
    }

    const scopeData = findScopeData(css)
    if (!scopeData?.styleId || scopeData.noPortalLayoutStyles !== '') {
      return
    }

    node.textContent = replaceOptimusPrefix(css, scopeData.styleId)
  })
}

interface ScopeData {
  styleId: string
  noPortalLayoutStyles: string | undefined
}

function findScopeData(css: string): ScopeData | undefined {
  const ngHostAttribute = /_nghost-([^\]]*)/.exec(css)
  if (!ngHostAttribute) return undefined

  let element = document.querySelector<HTMLElement>(`[${ngHostAttribute[0]}]`)
  while (element) {
    const styleId = element.dataset[dataStyleIdKey]
    if (styleId) return { styleId, noPortalLayoutStyles: element.dataset[dataNoPortalLayoutStylesKey] }
    element = element.parentElement
  }
  return undefined
}
