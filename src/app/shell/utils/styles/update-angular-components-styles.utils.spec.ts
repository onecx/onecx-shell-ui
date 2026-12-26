import { dataNoPortalLayoutStylesKey, dataStyleIdKey } from '@onecx/angular-utils'

import { updateAngularComponentsStyles } from './update-angular-components-styles.utils'

const componentCss = '[_nghost-owner] { --p-color: red; }'

function addTo(parent: Node, ...nodes: Node[]): MutationRecord[] {
  const observer = new MutationObserver(() => undefined)
  observer.observe(parent, { childList: true })
  nodes.forEach((node) => parent.appendChild(node))
  const records = observer.takeRecords()
  observer.disconnect()
  return records
}

function createStyle(css: string): HTMLStyleElement {
  const style = document.createElement('style')
  style.textContent = css
  return style
}

function addOwner(parent: HTMLElement): HTMLElement {
  const owner = document.createElement('div')
  owner.setAttribute('_nghost-owner', '')
  parent.appendChild(owner)
  return owner
}

function createApp(): HTMLElement {
  const app = document.createElement('div')
  app.dataset[dataStyleIdKey] = 'product|app'
  app.dataset[dataNoPortalLayoutStylesKey] = ''
  document.body.appendChild(app)
  return app
}

describe('updateAngularComponentsStyles', () => {
  beforeEach(() => {
    document.head.innerHTML = ''
    document.body.innerHTML = ''
  })

  it('given an app without portal layout styles, when a component style is added, then its prefix is scoped', () => {
    addOwner(createApp())
    const style = createStyle(componentCss)

    updateAngularComponentsStyles(addTo(document.head, style))

    expect(style.textContent).toBe('[_nghost-owner] { --product-app-color: red; }')
  })

  it('given an ordinary style, when processed, then it is unchanged', () => {
    addOwner(createApp())
    const style = createStyle('body { --p-color: red; }')

    updateAngularComponentsStyles(addTo(document.head, style))

    expect(style.textContent).toBe('body { --p-color: red; }')
  })

  it('given an empty style, when processed, then it stays empty', () => {
    const style = createStyle('')

    updateAngularComponentsStyles(addTo(document.head, style))

    expect(style.textContent).toBe('')
  })

  it('given an added node without any text content, when processed, then it is ignored', () => {
    const emptyDocument = document.implementation.createDocument(null, null)
    const doctype = document.implementation.createDocumentType('html', '', '')
    const records = addTo(emptyDocument, doctype)

    expect(() => updateAngularComponentsStyles(records)).not.toThrow()
  })

  it('given a component style whose text is gone before rewriting, when processed, then nothing is written', () => {
    const style = createStyle('')
    const content = jest.fn().mockReturnValueOnce(componentCss).mockReturnValue(null)
    const records = addTo(document.head, style)
    Object.defineProperty(style, 'textContent', { configurable: true, get: content })

    expect(() => updateAngularComponentsStyles(records)).not.toThrow()
  })

  it('given no element owns the component style, when processed, then it is unchanged', () => {
    const style = createStyle(componentCss)

    updateAngularComponentsStyles(addTo(document.head, style))

    expect(style.textContent).toBe(componentCss)
  })

  it('given a host attribute without component id, when processed, then the style is unchanged', () => {
    const style = createStyle('[_nghost] { --p-color: red; }')

    updateAngularComponentsStyles(addTo(document.head, style))

    expect(style.textContent).toBe('[_nghost] { --p-color: red; }')
  })

  it('given an owner outside any app, when processed, then the style is unchanged', () => {
    addOwner(document.body)
    const style = createStyle(componentCss)

    updateAngularComponentsStyles(addTo(document.head, style))

    expect(style.textContent).toBe(componentCss)
  })

  it('given an app that uses portal layout styles, when processed, then the style is unchanged', () => {
    const app = createApp()
    delete app.dataset[dataNoPortalLayoutStylesKey]
    addOwner(app)
    const style = createStyle(componentCss)

    updateAngularComponentsStyles(addTo(document.head, style))

    expect(style.textContent).toBe(componentCss)
  })
})
