import { TestBed } from '@angular/core/testing'
import { Event as RouterEvent, NavigationEnd } from '@angular/router'
import { CONFIG_KEY, ConfigurationService, POLYFILL_SCOPE_MODE } from '@onecx/angular-integration-interface'
import { ConfigurationServiceMock, provideConfigurationServiceMock } from '@onecx/angular-integration-interface/mocks'
import { dataIntermediateStyleIdKey, dataStyleIdKey } from '@onecx/angular-utils'
import { Subject } from 'rxjs'

import { updateStyleSheets } from 'src/scope-polyfill/polyfill'
import { dynamicContentInitializer } from './dynamic-content-initializer.utils'
import { MARKED_FOR_WRAPPING } from './shared-styles-host-overwrites.utils'
import type { MockInstance } from 'vitest'

vi.mock('src/scope-polyfill/polyfill', () => ({
  updateStyleSheets: vi.fn(),
  createNodeList: (nodes: Node[]) => nodes
}))

type CreateElement = (context: { this: object }, tagName: string) => HTMLElement

type DynamicDocument = Document & {
  createElementFromSharedStylesHost: CreateElement
  createElementFromPrimeNg: CreateElement
  createElementFromMaterial: CreateElement
  createOnecxElement: CreateElement
  createOnecxDynamicContainer: (containerTagName: string, appElementName: string) => HTMLElement
}

const dynamicDocument = document as DynamicDocument
const factories = [
  'createElementFromSharedStylesHost',
  'createElementFromPrimeNg',
  'createElementFromMaterial',
  'createOnecxElement',
  'createOnecxDynamicContainer'
]

let routerEvents: Subject<RouterEvent>
let addedListeners: MockInstance

function addStyledApp(styleId: string): HTMLElement {
  const app = document.createElement('ocx-app')
  app.dataset[dataStyleIdKey] = styleId
  document.body.appendChild(app)
  return app
}

async function initialize(polyfillMode = ''): Promise<void> {
  TestBed.configureTestingModule({ providers: [provideConfigurationServiceMock()] })
  const config: ConfigurationServiceMock = TestBed.inject(ConfigurationServiceMock)
  await config.init({ [CONFIG_KEY.POLYFILL_SCOPE_MODE]: polyfillMode })
  await dynamicContentInitializer(TestBed.inject(ConfigurationService), routerEvents)
}

function setUp(): void {
  document.body.innerHTML = ''
  globalThis.onecxTriggerElement = null
  routerEvents = new Subject<RouterEvent>()
  addedListeners = vi.spyOn(document, 'addEventListener')
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.mocked(updateStyleSheets).mockClear()
}

function cleanUp(): void {
  addedListeners.mock.calls.forEach(([type, listener]) => document.removeEventListener(type, listener))
  factories.forEach((factory) => Reflect.deleteProperty(document, factory))
  Reflect.deleteProperty(document.body, 'appendChild')
  Reflect.deleteProperty(document.body, 'removeChild')
  vi.restoreAllMocks()
}

describe('dynamicContentInitializer element factories', () => {
  beforeEach(setUp)
  afterEach(cleanUp)

  it('given an app, when Angular creates a shared style, then it is marked for wrapping with the app style', async () => {
    addStyledApp('product|app')
    await initialize()

    const context = { this: { appId: { appElementName: 'ocx-app' } } }
    const style = dynamicDocument.createElementFromSharedStylesHost(context, 'style')

    expect(style.dataset[MARKED_FOR_WRAPPING]).toBe('product|app')
  })

  it('given a PrimeNg component in an app, when it creates an element, then the element keeps the app style', async () => {
    const app = addStyledApp('product|app')
    await initialize()

    const element = dynamicDocument.createElementFromPrimeNg({ this: { el: { nativeElement: app } } }, 'div')

    expect(element.dataset[dataIntermediateStyleIdKey]).toBe('product|app')
  })

  it.each(['createElementFromMaterial', 'createOnecxElement'] as const)(
    'given a hovered app element, when %s is used, then the element keeps the app style',
    async (factory) => {
      const app = addStyledApp('product|app')
      await initialize()
      app.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))

      const element = dynamicDocument[factory]({ this: {} }, 'div')

      expect(element.dataset[dataIntermediateStyleIdKey]).toBe('product|app')
    }
  )

  it('given an app, when a dynamic container is created for it, then it is added to body with the app style', async () => {
    addStyledApp('product|app')
    await initialize()

    const container = dynamicDocument.createOnecxDynamicContainer('section', 'ocx-app')

    expect(container.parentElement).toBe(document.body)
    expect(container.dataset[dataStyleIdKey]).toBe('product|app')
  })
})

describe('dynamicContentInitializer page listeners', () => {
  beforeEach(setUp)
  afterEach(cleanUp)

  it('given a focused app element, when an element is added to body, then its wrapper has the app style', async () => {
    const app = addStyledApp('product|app')
    await initialize()
    app.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))

    const child = document.createElement('main')
    document.body.appendChild(child)

    expect(child.parentElement?.dataset[dataStyleIdKey]).toBe('product|app')
  })

  it('given a removed trigger element, when a navigation ends, then the trigger element is forgotten', async () => {
    const app = addStyledApp('product|app')
    await initialize()
    app.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    app.remove()

    routerEvents.next(new NavigationEnd(1, '/next', '/next'))

    expect(globalThis.onecxTriggerElement).toBeNull()
  })
})

describe('dynamicContentInitializer polyfill mode', () => {
  beforeEach(setUp)
  afterEach(cleanUp)

  it('given precision mode without scope support, when an element is added to body, then styles are updated', async () => {
    addStyledApp('product|app')
    await initialize(POLYFILL_SCOPE_MODE.PRECISION)
    globalThis.onecxTriggerElement = document.querySelector('ocx-app')

    document.body.appendChild(document.createElement('div'))

    const wrapper = document.body.lastElementChild
    expect(updateStyleSheets).toHaveBeenCalledWith([expect.objectContaining({ addedNodes: [wrapper] })])
  })

  it('given no precision mode, when an element is added to body, then styles are not updated', async () => {
    addStyledApp('product|app')
    await initialize()
    globalThis.onecxTriggerElement = document.querySelector('ocx-app')

    document.body.appendChild(document.createElement('div'))

    expect(updateStyleSheets).not.toHaveBeenCalled()
  })
})
