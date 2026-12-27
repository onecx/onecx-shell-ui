import { APP_ID, Injector } from '@angular/core'

import { dataIntermediateStyleIdKey, dataStyleIdKey } from '@onecx/angular-utils'

import { ensureCreateOnecxDynamicContainer, ensureCreateOnecxElement } from './dynamic-content.utils'

type MarkedElement = HTMLElement & { onecx?: { markers: string[] } }

type DynamicDocument = Document & {
  createOnecxElement: (context: { this: object }, tagName: string) => MarkedElement
  createOnecxDynamicContainer: (containerTagName: string, appElementName: string) => HTMLElement
}

const dynamicDocument = document as DynamicDocument

function addStyledElement(tagName: string, styleId: string) {
  const element = document.createElement(tagName)
  element.dataset[dataStyleIdKey] = styleId
  document.body.appendChild(element)
  return element
}

function resetDocument() {
  document.body.innerHTML = ''
  globalThis.onecxTriggerElement = null
  jest.restoreAllMocks()
}

describe('createOnecxElement', () => {
  beforeEach(() => {
    resetDocument()
    ensureCreateOnecxElement()
  })

  it('given no style data source, when an element is created, then it is marked as created by OneCX', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)

    const element = dynamicDocument.createOnecxElement({ this: {} }, 'span')

    expect(element.onecx?.markers).toContain('createOnecxElement')
    expect(element.dataset[dataIntermediateStyleIdKey]).toBeUndefined()
  })

  it('given a styled trigger element, when an element is created, then it inherits the trigger style id', () => {
    globalThis.onecxTriggerElement = addStyledElement('button', 'product|app')

    const element = dynamicDocument.createOnecxElement({ this: {} }, 'button')

    expect(element.dataset[dataIntermediateStyleIdKey]).toBe('product|app')
  })

  it('given a calling context with an injector, when an element is created, then it takes the style id of the app element', () => {
    addStyledElement('ocx-injected-app', 'injector|app')
    const injector = Injector.create({
      providers: [{ provide: APP_ID, useValue: { appElementName: 'ocx-injected-app' } }]
    })

    const element = dynamicDocument.createOnecxElement({ this: { injector } }, 'i')

    expect(element.dataset[dataIntermediateStyleIdKey]).toBe('injector|app')
  })
})

describe('createOnecxDynamicContainer', () => {
  beforeEach(() => {
    resetDocument()
    ensureCreateOnecxDynamicContainer()
  })

  it('given a styled app element, when a container is created, then it is added to body with the app style id', () => {
    addStyledElement('ocx-app', 'product|app')

    const container = dynamicDocument.createOnecxDynamicContainer('section', 'ocx-app')

    expect(container.dataset[dataStyleIdKey]).toBe('product|app')
    expect(container.parentElement).toBe(document.body)
  })

  it('given no app element, when a container is created, then it has no style data and a warning is logged', () => {
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => undefined)

    const container = dynamicDocument.createOnecxDynamicContainer('section', 'missing-app')

    expect(container.dataset[dataStyleIdKey]).toBeUndefined()
    expect(warning).toHaveBeenCalledWith(
      'Could not find style data for app element, dynamic container will be created without style data',
      { elementName: 'missing-app' }
    )
  })
})
