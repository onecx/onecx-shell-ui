import { POLYFILL_SCOPE_MODE } from '@onecx/angular-integration-interface'
import {
  isCssScopeRuleSupported,
  dataMfeElementKey,
  dataNoPortalLayoutStylesKey,
  dataOnecxDynamicContainerKey,
  dataStyleIdKey,
  StyleData
} from '@onecx/angular-utils'
import { createNodeList, updateStyleSheets } from 'src/scope-polyfill/polyfill'
import {
  appendStyleData,
  findStyleDataWrapper,
  markElement,
  removeStyleDataRecursive,
  stopObservingStyleDataWrapper,
  wrapWithDiv
} from './style-data.utils'
import { getOnecxTriggerElement } from './onecx-trigger-element.utils'
import { getStyleDataOrIntermediateStyleData } from '@onecx/angular-utils/style'

type blackListCondition = (newChild: Node) => boolean
type blackListCallback = (newChild: Node) => void
type blackListItem = {
  condition: blackListCondition
  callback?: blackListCallback
}

const blackListConditions: blackListItem[] = [
  {
    condition: (newChild: Node) =>
      newChild instanceof HTMLElement && newChild.classList.contains('cdk-overlay-container'),
    callback: (newChild: Node) => {
      overwriteAngularMaterialOverlayContainer(newChild)
    }
  },
  {
    condition: (newChild: Node) => newChild instanceof HTMLElement && newChild.classList.contains('cdk-visually-hidden')
  },
  {
    condition: (newChild: Node) =>
      newChild instanceof HTMLElement && newChild.dataset[dataOnecxDynamicContainerKey] !== undefined
  }
]

const patchedOverlayContainers = new WeakSet<Node>()

export function ensureBodyChangesIncludeStyleData(polyfillMode: string | undefined) {
  overwriteBodyAppendChild(polyfillMode)
  overwriteBodyInsertBefore(polyfillMode)
  overwriteBodyReplaceChild(polyfillMode)
  overwriteBodyRemoveChild()
}

// When appending children to body create a wrapper with style isolation data and recompute style sheets for browsers not supporting @scope rule so all added elements are styled correctly immediately on the page
// The caller gets its own node back, not the wrapper
function overwriteBodyAppendChild(polyfillMode: string | undefined) {
  const originalAppendChild = document.body.appendChild
  document.body.appendChild = function (newChild: Node): any {
    addToBody(newChild, (child) => originalAppendChild.call(this, child), polyfillMode)
    return newChild
  }
}

// The reference node may be wrapped, so the wrapper is the actual child of body
function overwriteBodyInsertBefore(polyfillMode: string | undefined) {
  const originalInsertBefore = document.body.insertBefore
  document.body.insertBefore = function (newChild: Node, referenceChild: Node | null): any {
    const reference = referenceChild && wrapperOrSelf(referenceChild)
    addToBody(newChild, (child) => originalInsertBefore.call(this, child, reference), polyfillMode)
    return newChild
  }
}

function overwriteBodyReplaceChild(polyfillMode: string | undefined) {
  const originalReplaceChild = document.body.replaceChild
  document.body.replaceChild = function (newChild: Node, oldChild: any): any {
    const childToReplace = wrapperOrSelf(oldChild)
    addToBody(newChild, (child) => originalReplaceChild.call(this, child, childToReplace), polyfillMode)
    stopObservingStyleDataWrapper(childToReplace as HTMLElement)
    return oldChild
  }
}

function addToBody(newChild: Node, add: (child: Node) => void, polyfillMode: string | undefined) {
  // if new child matches any black list condition then do not wrap it, only run callback if required
  const blackListItem = blackListConditions.find((item) => item.condition(newChild))
  if (blackListItem) {
    blackListItem.callback?.(newChild)
    add(newChild)
    return
  }

  // wrap new child with style data coming from child elements or from trigger element if available
  // this ensures globally added elements to body are styled correctly according to the origin they come from
  markElement(newChild, 'overwriteAppendChild')
  const childToAdd = wrapIfHtmlElement(newChild)
  add(childToAdd)
  updatePrecisionModeStyleSheets(childToAdd, polyfillMode)
}

function wrapperOrSelf(child: Node): Node {
  return (child instanceof HTMLElement && findStyleDataWrapper(child)) || child
}

// When removing children from the body make sure to remove the wrapper with style isolation data
function overwriteBodyRemoveChild() {
  return overwriteRemoveChild(document.body)
}

function overwriteRemoveChild(el: Node) {
  const originalRemoveChild = el.removeChild
  el.removeChild = function (child: Node): any {
    const childToRemove = wrapperOrSelf(child)
    // only wrappers are observed, for every other node there is nothing to stop
    stopObservingStyleDataWrapper(childToRemove as HTMLElement)
    return originalRemoveChild.call(this, childToRemove)
  }
}

function wrapIfHtmlElement(newChild: Node): Node {
  if (!(newChild instanceof HTMLElement)) {
    return newChild
  }
  const wrapper = wrapWithDiv(newChild, findStyleDataForAddedElement(newChild))
  removeStyleDataRecursive(newChild)
  return wrapper
}

// Style data of the element itself wins over the one of the element which triggered its creation
function findStyleDataForAddedElement(element: HTMLElement) {
  const onecxTriggerElement = getOnecxTriggerElement()
  const triggerElementStyleData = onecxTriggerElement ? getStyleDataOrIntermediateStyleData(onecxTriggerElement) : null
  const childElementStyleData = getStyleDataOrIntermediateStyleData(element)
  return childElementStyleData ?? triggerElementStyleData ?? undefined
}

function updatePrecisionModeStyleSheets(addedChild: Node, polyfillMode: string | undefined) {
  if (!isCssScopeRuleSupported() && polyfillMode === POLYFILL_SCOPE_MODE.PRECISION) {
    updateStyleSheets([
      {
        type: 'childList',
        target: document.body,
        addedNodes: createNodeList([addedChild]),
        attributeName: null,
        attributeNamespace: null,
        nextSibling: null,
        oldValue: null,
        previousSibling: null,
        removedNodes: createNodeList([])
      } as MutationRecord
    ])
  }
}

/**
 * Leave cdk-overlay-container unstyled when adding to the DOM.
 *
 * When adding a child to cdk-overlay-container:
 * - get style data of the appended child
 * - set style data on the cdk container
 */
function overwriteAngularMaterialOverlayContainer(cdkNode: Node) {
  // the same container is appended again on every fullscreen change, patching it twice would lose the style data
  if (patchedOverlayContainers.has(cdkNode)) return
  patchedOverlayContainers.add(cdkNode)

  const originalAppendChild = cdkNode.appendChild
  cdkNode.appendChild = function (newChild: Node): any {
    markElement(newChild, 'overwriteAppendChild')
    if (newChild instanceof HTMLElement) {
      const styleData = findStyleDataForAddedElement(newChild)

      // Set style data on the cdk-overlay-container directly to have fresh value
      if (styleData) {
        replaceStyleData(this as HTMLElement, styleData)
      }
      // Remove style data from children
      removeStyleDataRecursive(newChild)
    }
    return originalAppendChild.call(this, newChild)
  }

  overwriteRemoveChild(cdkNode)
}

// Keys which the new style data does not have must not survive from the previously appended overlay
function replaceStyleData(element: HTMLElement, styleData: StyleData) {
  delete element.dataset[dataStyleIdKey]
  delete element.dataset[dataNoPortalLayoutStylesKey]
  delete element.dataset[dataMfeElementKey]
  appendStyleData(element, styleData)
}
