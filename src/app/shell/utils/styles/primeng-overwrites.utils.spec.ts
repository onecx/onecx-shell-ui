import { dataIntermediateStyleIdKey, dataStyleIdKey } from '@onecx/angular-utils'

import { ensurePrimengDynamicDataIncludesIntermediateStyleData } from './primeng-overwrites.utils'

type DynamicDocument = Document & {
  createElementFromPrimeNg: (context: { this: object }, tagName: string) => HTMLElement
}

const dynamicDocument = document as DynamicDocument

function addElementOfApp(styleId: string): HTMLElement {
  const element = document.createElement('div')
  element.dataset[dataStyleIdKey] = styleId
  document.body.appendChild(element)
  return element
}

function componentContext(nativeElement: HTMLElement) {
  return { this: { el: { nativeElement } } }
}

describe('primeNg overwrites utils', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    globalThis.onecxTriggerElement = null
    jest.restoreAllMocks()
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    ensurePrimengDynamicDataIncludesIntermediateStyleData()
  })

  it('given no context and no trigger, when an element is created, then it has no style data', () => {
    const element = dynamicDocument.createElementFromPrimeNg({ this: {} }, 'u')

    expect(element.tagName).toBe('U')
    expect(element.dataset[dataIntermediateStyleIdKey]).toBeUndefined()
  })

  it('given PrimeNG creates an element, when it is returned, then it is marked as created by PrimeNG', () => {
    const element = dynamicDocument.createElementFromPrimeNg({ this: {} }, 'u')

    expect(element).toHaveProperty('onecx.markers', ['createElementFromPrimeNg'])
  })

  it('given only a trigger element, when an element is created, then it gets the trigger style data', () => {
    globalThis.onecxTriggerElement = addElementOfApp('product|trigger')

    const element = dynamicDocument.createElementFromPrimeNg({ this: {} }, 'i')

    expect(element.dataset[dataIntermediateStyleIdKey]).toBe('product|trigger')
  })

  it('given a component context, when an element is created, then it gets the component style data', () => {
    const context = componentContext(addElementOfApp('product|context'))

    const element = dynamicDocument.createElementFromPrimeNg(context, 'b')

    expect(element.dataset[dataIntermediateStyleIdKey]).toBe('product|context')
  })

  it('given a component context and a trigger, when an element is created, then the component wins', () => {
    globalThis.onecxTriggerElement = addElementOfApp('product|trigger')
    const context = componentContext(addElementOfApp('product|context'))

    const element = dynamicDocument.createElementFromPrimeNg(context, 'b')

    expect(element.dataset[dataIntermediateStyleIdKey]).toBe('product|context')
  })

  it('given a context without style data, when an element is created, then the trigger is used', () => {
    globalThis.onecxTriggerElement = addElementOfApp('product|trigger')
    const context = componentContext(document.createElement('div'))

    const element = dynamicDocument.createElementFromPrimeNg(context, 'b')

    expect(element.dataset[dataIntermediateStyleIdKey]).toBe('product|trigger')
  })
})
