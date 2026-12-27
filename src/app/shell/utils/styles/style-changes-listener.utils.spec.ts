import {
  dataNoPortalLayoutStylesKey,
  dataStyleIdAttribute,
  dataStyleIdKey,
  dataStyleIsolationAttribute
} from '@onecx/angular-utils'

import { MARKED_AS_WRAPPED, MARKED_FOR_WRAPPING } from './shared-styles-host-overwrites.utils'
import { styleChangesListenerInitializer } from './style-changes-listener.utils'

const componentCss = '[_nghost-owner] { --p-color: red; }'

function createStyle(css: string): HTMLStyleElement {
  const style = document.createElement('style')
  style.textContent = css
  return style
}

/** Mutation observers report changes asynchronously */
const observersNotified = () => new Promise((resolve) => setTimeout(resolve, 0))

function addComponentOwner(): void {
  const app = document.createElement('div')
  app.dataset[dataStyleIdKey] = 'product|app'
  app.dataset[dataNoPortalLayoutStylesKey] = ''
  const owner = document.createElement('div')
  owner.setAttribute('_nghost-owner', '')
  app.appendChild(owner)
  document.body.appendChild(app)
}

describe('styleChangesListenerInitializer', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  // a new head detaches the observer of the previous test
  afterEach(() => document.head.replaceWith(document.createElement('head')))

  it('given the listener, when an Angular component style is added to head, then its prefix is scoped', async () => {
    addComponentOwner()
    styleChangesListenerInitializer()
    const style = createStyle(componentCss)

    document.head.appendChild(style)
    await observersNotified()

    expect(style.textContent).toBe('[_nghost-owner] { --product-app-color: red; }')
  })

  it('given the listener, when a style marked for wrapping is added to head, then it is wrapped', async () => {
    styleChangesListenerInitializer()
    const style = createStyle('h1 { color: red; }')
    style.dataset[MARKED_FOR_WRAPPING] = 'product|app'

    document.head.appendChild(style)
    await observersNotified()

    const wrapped = document.head.querySelector('style')
    expect(wrapped?.textContent).toContain(
      `@scope([${dataStyleIdAttribute}="product|app"]) to ([${dataStyleIsolationAttribute}])`
    )
    expect(wrapped?.textContent).toContain('h1 { color: red; }')
    expect(wrapped?.dataset[MARKED_AS_WRAPPED]).toBe('')
  })

  it('given the listener, when a component style is added outside head, then it is unchanged', async () => {
    addComponentOwner()
    styleChangesListenerInitializer()
    const style = createStyle(componentCss)

    document.body.appendChild(style)
    await observersNotified()

    expect(style.textContent).toBe(componentCss)
  })
})
