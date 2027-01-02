import { updateStyleSheets } from 'src/scope-polyfill/polyfill'
import { FakeStyleSheet, installFakeCssRuleClasses } from './cssom.fake'
import { asStyleSheetList, createSheet, firstPath, flushObservers, trackObservers } from './polyfill.fixtures'
import { recordMutations } from './mutation-records.fixtures'

function appSheet(styleId: string, rules = '.a {color: red;}') {
  return createSheet(
    `@supports (@scope([data-style-id="${styleId}"]:is([data-no-portal-layout-styles], [data-mfe-element])) to ([data-style-isolation])) {${rules}}`
  )
}

function useSheets(...sheets: FakeStyleSheet[]) {
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(asStyleSheetList(...sheets))
}

function appHtml(styleId: string, content: string) {
  return `<div data-style-id="${styleId}" data-mfe-element>${content}</div>`
}

const unselected = '.a:where(0) {color: red;}'
const styled = `.a:where(${firstPath}) {color: red;}`
const secondAppPath = ':root  > :nth-child(2)  > :nth-child(2)  > :nth-child(1) '

describe('scope polyfill updateStyleSheets scope selection', () => {
  let disconnectObservers: () => void

  beforeAll(() => installFakeCssRuleClasses())
  beforeEach(() => {
    document.body.innerHTML = ''
    disconnectObservers = trackObservers()
  })
  afterEach(() => {
    disconnectObservers()
    vi.restoreAllMocks()
  })

  it('given two applications, when only one changes, then the sheet of the other one is not updated', () => {
    document.body.innerHTML = appHtml('first', '<p class="a"></p>') + appHtml('second', '<p class="a"></p>')
    const first = appSheet('first')
    const second = appSheet('second')
    useSheets(first, second)
    const changed = document.body.children[1].firstElementChild as Element

    updateStyleSheets(recordMutations(document.body, () => changed.setAttribute('title', 'changed')))

    expect([first.texts(), second.texts()]).toEqual([[unselected], [`.a:where(${secondAppPath}) {color: red;}`]])
  })

  it('given a change deep inside an application, when updated, then the sheet of the application is updated', () => {
    document.body.innerHTML = appHtml('app', '<section><p class="a"></p></section>')
    const sheet = appSheet('app', '.a {color: red;}')
    useSheets(sheet)
    const deep = document.querySelector('p') as Element

    updateStyleSheets(recordMutations(document.body, () => deep.setAttribute('title', 'changed')))

    expect(sheet.texts()).toEqual([
      `.a:where(:root  > :nth-child(2)  > :nth-child(1)  > :nth-child(1)  > :nth-child(1) ) {color: red;}`
    ])
  })

  it('given a change in an element of the body without a style id, when updated, then the sheet of dynamic content is updated', () => {
    document.body.innerHTML = '<div><p class="a"></p></div>'
    const sheet = createSheet(
      '@supports (@scope(body>:not([data-no-portal-layout-styles])) to ([data-style-isolation])) {.a {color: red;}}'
    )
    useSheets(sheet)
    const dynamic = document.body.firstElementChild as Element

    updateStyleSheets(recordMutations(document.body, () => dynamic.setAttribute('title', 'changed')))

    expect(sheet.texts()).toEqual([styled])
  })

  it('given two sheets of one scope, when updated, then each selector is looked up in the changed elements once', () => {
    document.body.innerHTML = appHtml('app', '<p class="a"></p>')
    useSheets(appSheet('app'), appSheet('app'))
    const changed = document.querySelector('p') as Element
    const lookups = vi.spyOn(Element.prototype, 'querySelector')

    updateStyleSheets(recordMutations(document.body, () => changed.setAttribute('title', 'changed')))

    expect(lookups.mock.calls.filter(([selector]) => selector === '.a')).toHaveLength(1)
  })

  it('given an updated sheet, when the text of its style node changes, then its rules are updated again', async () => {
    document.body.innerHTML = appHtml('app', '<p class="a"></p>')
    const sheet = appSheet('app')
    sheet.ownerNode.append('.a {color: red;}')
    useSheets(sheet)
    const changed = document.querySelector('p') as Element
    updateStyleSheets(recordMutations(document.body, () => changed.setAttribute('title', 'changed')))
    document.querySelector('div')?.append(Object.assign(document.createElement('p'), { className: 'a' }))

    ;(sheet.ownerNode.firstChild as Text).data = '.a {color: blue;}'
    await flushObservers()

    expect(sheet.texts()).toEqual([
      `.a:where(${firstPath}, :root  > :nth-child(2)  > :nth-child(1)  > :nth-child(2) ) {color: red;}`
    ])
  })

  it('given an updated sheet without a supports rule, when its style node changes, then nothing is warned', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    document.body.innerHTML = appHtml('app', '<p class="a"></p>')
    const sheet = appSheet('app')
    useSheets(sheet)
    const changed = document.querySelector('p') as Element
    updateStyleSheets(recordMutations(document.body, () => changed.setAttribute('title', 'changed')))

    sheet.ownerNode.append('changed')
    await flushObservers()

    expect(warn).not.toHaveBeenCalled()
  })
})
