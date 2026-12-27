import {
  dataIntermediateMfeElementKey,
  dataIntermediateNoPortalLayoutStylesKey,
  dataIntermediateStyleIdKey,
  dataMfeElementKey,
  dataNoPortalLayoutStylesKey,
  dataStyleIdKey,
  dataStyleIsolationKey
} from '@onecx/angular-utils'

import {
  appendIntermediateStyleData,
  appendStyleData,
  createWrapper,
  dataWrapperElementAttribute,
  dataWrapperElementKey,
  findStyleDataWrapper,
  markElement,
  observeStyleDataWrapper,
  removeStyleDataRecursive,
  stopObservingStyleDataWrapper,
  wrapWithDiv
} from './style-data.utils'

const fullStyleData = { styleId: 'app', noPortalLayoutStyles: '', mfeElement: '' }
const emptyStyleData = { styleId: '', noPortalLayoutStyles: undefined, mfeElement: undefined }

const elementWithStyleData = () => {
  const element = document.createElement('span')
  appendStyleData(element, fullStyleData)
  appendIntermediateStyleData(element, fullStyleData)
  return element
}

/** MutationObserver callbacks run asynchronously. */
const mutationsDelivered = () => new Promise((resolve) => setTimeout(resolve, 0))

const attachedWrapperWith = (...children: Node[]) => {
  const wrapper = createWrapper(fullStyleData)
  wrapper.append(...children)
  document.body.appendChild(wrapper)
  return wrapper
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('markElement', () => {
  it('given an unmarked element, when marked, then it carries the marker', () => {
    const element: { onecx?: { markers?: string[] } } = {}

    markElement(element, 'first')

    expect(element.onecx?.markers).toEqual(['first'])
  })

  it('given a marked element, when marked again, then it carries both markers in order', () => {
    const element = { onecx: { markers: ['first'] } }

    markElement(element, 'second')

    expect(element.onecx.markers).toEqual(['first', 'second'])
  })
})

describe('createWrapper', () => {
  it('given no style data, when a wrapper is created, then it is marked as wrapper without style isolation', () => {
    const wrapper = createWrapper()

    expect(wrapper.dataset[dataWrapperElementKey]).toBe('')
    expect(wrapper.dataset[dataStyleIsolationKey]).toBeUndefined()
  })

  it('given style data, when a wrapper is created, then it carries the style data', () => {
    const wrapper = createWrapper(fullStyleData)

    expect(wrapper.dataset).toMatchObject({
      [dataStyleIdKey]: 'app',
      [dataNoPortalLayoutStylesKey]: '',
      [dataMfeElementKey]: ''
    })
  })
})

describe('wrapWithDiv and findStyleDataWrapper', () => {
  it('given an element, when wrapped, then the wrapper contains it', () => {
    const element = document.createElement('button')

    const wrapper = wrapWithDiv(element, fullStyleData)

    expect(wrapper.firstElementChild).toBe(element)
  })

  it('given an element inside a wrapper, when the wrapper is looked up, then the nearest wrapper is found', () => {
    const nested = document.createElement('span')
    const wrapper = wrapWithDiv(nested)
    createWrapper().appendChild(wrapper)

    expect(findStyleDataWrapper(nested)).toBe(wrapper)
  })

  it('given an element outside of any wrapper, when the wrapper is looked up, then nothing is found', () => {
    expect(findStyleDataWrapper(document.createElement('div'))).toBeNull()
  })
})

describe('appendStyleData', () => {
  it('given complete style data, when appended, then the element is isolated and carries the data', () => {
    const element = document.createElement('div')

    appendStyleData(element, { styleId: 'app', noPortalLayoutStyles: 'false', mfeElement: 'remote' })

    expect(element.dataset).toMatchObject({
      [dataStyleIsolationKey]: '',
      [dataStyleIdKey]: 'app',
      [dataNoPortalLayoutStylesKey]: 'false',
      [dataMfeElementKey]: 'remote'
    })
  })

  it('given empty style data, when appended, then the element is only isolated', () => {
    const element = document.createElement('div')

    appendStyleData(element, emptyStyleData)

    expect(element.getAttributeNames()).toEqual(['data-style-isolation'])
    expect(element.dataset[dataStyleIsolationKey]).toBe('')
  })
})

describe('appendIntermediateStyleData', () => {
  it('given complete style data, when appended, then the element carries the intermediate data', () => {
    const element = document.createElement('div')

    appendIntermediateStyleData(element, fullStyleData)

    expect(element.dataset).toMatchObject({
      [dataIntermediateStyleIdKey]: 'app',
      [dataIntermediateNoPortalLayoutStylesKey]: '',
      [dataIntermediateMfeElementKey]: ''
    })
  })

  it('given empty style data, when appended, then only an empty intermediate style id is set', () => {
    const element = document.createElement('div')

    appendIntermediateStyleData(element, emptyStyleData)

    expect(element.dataset[dataIntermediateStyleIdKey]).toBe('')
    expect(element.dataset[dataIntermediateNoPortalLayoutStylesKey]).toBeUndefined()
    expect(element.dataset[dataIntermediateMfeElementKey]).toBeUndefined()
  })
})

describe('removeStyleDataRecursive', () => {
  it('given nested elements with style data, when removed recursively, then only the wrapper marker is left', () => {
    const child = elementWithStyleData()
    const wrapper = createWrapper(fullStyleData)
    wrapper.append(child, document.createTextNode('text'))

    removeStyleDataRecursive(wrapper)

    expect(wrapper.getAttributeNames()).toEqual([dataWrapperElementAttribute])
    expect(child.getAttributeNames()).toEqual([])
  })

  it('given a container without a dataset, when removed recursively, then its HTML children are cleared', () => {
    const container = document.createElementNS('urn:test', 'container')
    const child = elementWithStyleData()
    container.appendChild(child)

    removeStyleDataRecursive(container as HTMLElement)

    expect(child.getAttributeNames()).toEqual([])
  })
})

describe('observeStyleDataWrapper', () => {
  it('given an observed wrapper with two nodes, when one is removed, then the wrapper stays', async () => {
    const child = document.createElement('span')
    const wrapper = attachedWrapperWith(child, document.createTextNode('text'))
    observeStyleDataWrapper(wrapper)

    child.remove()
    await mutationsDelivered()

    expect(wrapper.isConnected).toBe(true)
  })

  it('given an observed wrapper with one node, when that node is removed, then the wrapper is removed', async () => {
    const text = document.createTextNode('text')
    const wrapper = attachedWrapperWith(text)
    observeStyleDataWrapper(wrapper)

    text.remove()
    await mutationsDelivered()

    expect(wrapper.isConnected).toBe(false)
  })

  it('given a wrapper removed once it was empty, when reused and emptied again, then it stays', async () => {
    const text = document.createTextNode('text')
    const wrapper = attachedWrapperWith(text)
    observeStyleDataWrapper(wrapper)
    text.remove()
    await mutationsDelivered()
    wrapper.appendChild(text)
    document.body.appendChild(wrapper)

    text.remove()
    await mutationsDelivered()

    expect(wrapper.isConnected).toBe(true)
  })
})

describe('stopObservingStyleDataWrapper', () => {
  it('given an observed wrapper, when observation stops and it is emptied, then it stays', async () => {
    const text = document.createTextNode('text')
    const wrapper = attachedWrapperWith(text)
    observeStyleDataWrapper(wrapper)

    stopObservingStyleDataWrapper(wrapper)
    text.remove()
    await mutationsDelivered()

    expect(wrapper.isConnected).toBe(true)
  })

  it('given a wrapper that was never observed, when observation stops and it is emptied, then it stays', async () => {
    const text = document.createTextNode('text')
    const wrapper = attachedWrapperWith(text)

    stopObservingStyleDataWrapper(wrapper)
    text.remove()
    await mutationsDelivered()

    expect(wrapper.isConnected).toBe(true)
  })
})
