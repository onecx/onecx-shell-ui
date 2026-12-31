import { dataNoPortalLayoutStylesKey, dataStyleIdKey } from '@onecx/angular-utils'

import { ensureBodyChangesIncludeStyleData } from './body-overwrites.utils'

export function resetBody() {
  document.body.innerHTML = ''
  globalThis.onecxTriggerElement = null
}

export function restoreBody() {
  Reflect.deleteProperty(document.body, 'appendChild')
  Reflect.deleteProperty(document.body, 'removeChild')
  Reflect.deleteProperty(document.body, 'insertBefore')
  Reflect.deleteProperty(document.body, 'replaceChild')
}

export function setStyleTrigger(styleId: string) {
  const trigger = document.createElement('div')
  trigger.dataset[dataStyleIdKey] = styleId
  document.body.append(trigger)
  globalThis.onecxTriggerElement = trigger
}

export function createOverlayContainer() {
  const container = document.createElement('div')
  container.classList.add('cdk-overlay-container')
  return container
}

export function appendOverlayContainer() {
  ensureBodyChangesIncludeStyleData(undefined)
  const container = createOverlayContainer()
  document.body.appendChild(container)
  return container
}

export function createStyledElement(styleId: string, { noPortalLayoutStyles = false } = {}) {
  const element = document.createElement('div')
  element.dataset[dataStyleIdKey] = styleId
  if (noPortalLayoutStyles) element.dataset[dataNoPortalLayoutStylesKey] = ''
  return element
}
