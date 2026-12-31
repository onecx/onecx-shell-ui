import { installFakeCssRuleClasses } from './cssom.fake'
import { createScopedSheet, renderApp, updateSheet } from './scoped-sheet.fixtures'

describe('CssStyleSheetHandler scope limit', () => {
  beforeAll(() => installFakeCssRuleClasses())

  it('given a limit element inside the root, when all elements are styled, then it and its content are left', () => {
    const app = renderApp('<p></p><div data-style-isolation><i></i></div>')
    const sheet = createScopedSheet('* {outline: 1px solid;}')

    updateSheet(sheet)

    const selected = document.querySelectorAll(sheet.texts()[0].split(' {')[0])
    expect(Array.from(selected)).toEqual([app.querySelector('p')])
  })

  it('given a root that carries the limit attribute, when its content is styled, then the content is selected', () => {
    const app = renderApp('<p></p>')
    app.setAttribute('data-style-isolation', '')
    const sheet = createScopedSheet('p {color: red;}')

    updateSheet(sheet)

    const selected = document.querySelectorAll(sheet.texts()[0].split(' {')[0])
    expect(Array.from(selected)).toEqual([app.querySelector('p')])
  })
})
