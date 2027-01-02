import * as utils from '../../scope-polyfill/utils'

describe('scope polyfill constants', () => {
  it('given the dataset keys, when read, then they name the data attributes of the shell', () => {
    expect({
      styleId: utils.dataStyleIdKey,
      mfeElement: utils.dataMfeElementKey,
      styleIsolation: utils.dataStyleIsolationKey,
      noPortalLayoutStyles: utils.dataNoPortalLayoutStylesKey,
      intermediateStyleId: utils.dataIntermediateStyleIdKey,
      intermediateMfeElement: utils.dataIntermediateMfeElementKey,
      intermediateStyleIsolation: utils.dataIntermediateStyleIsolationKey,
      intermediateNoPortalLayoutStyles: utils.dataIntermediateNoPortalLayoutStylesKey
    }).toEqual({
      styleId: 'styleId',
      mfeElement: 'mfeElement',
      styleIsolation: 'styleIsolation',
      noPortalLayoutStyles: 'noPortalLayoutStyles',
      intermediateStyleId: 'intermediateStyleId',
      intermediateMfeElement: 'intermediateMfeElement',
      intermediateStyleIsolation: 'intermediateStyleIsolation',
      intermediateNoPortalLayoutStyles: 'intermediateNoPortalLayoutStyles'
    })
  })

  it('given the dataset keys, when set on an element, then the matching data attributes are written', () => {
    const element = document.createElement('div')

    Object.values([
      utils.dataStyleIdKey,
      utils.dataMfeElementKey,
      utils.dataStyleIsolationKey,
      utils.dataNoPortalLayoutStylesKey,
      utils.dataIntermediateStyleIdKey,
      utils.dataIntermediateMfeElementKey,
      utils.dataIntermediateStyleIsolationKey,
      utils.dataIntermediateNoPortalLayoutStylesKey
    ]).forEach((key) => (element.dataset[key] = ''))

    expect(element.getAttributeNames()).toEqual([
      utils.dataStyleIdAttribute,
      utils.dataMfeElementAttribute,
      utils.dataStyleIsolationAttribute,
      utils.dataNoPortalLayoutStylesAttribute,
      utils.dataIntermediateStyleIdAttribute,
      utils.dataIntermediateMfeElementAttribute,
      utils.dataIntermediateStyleIsolationAttribute,
      utils.dataIntermediateNoPortalLayoutStylesAttribute
    ])
  })

  it('given the attribute names, when read, then they are the kebab-case names of the shell', () => {
    expect([
      utils.dataStyleIdAttribute,
      utils.dataMfeElementAttribute,
      utils.dataStyleIsolationAttribute,
      utils.dataNoPortalLayoutStylesAttribute,
      utils.dataIntermediateStyleIdAttribute,
      utils.dataIntermediateMfeElementAttribute,
      utils.dataIntermediateStyleIsolationAttribute,
      utils.dataIntermediateNoPortalLayoutStylesAttribute
    ]).toEqual([
      'data-style-id',
      'data-mfe-element',
      'data-style-isolation',
      'data-no-portal-layout-styles',
      'data-intermediate-style-id',
      'data-intermediate-mfe-element',
      'data-intermediate-style-isolation',
      'data-intermediate-no-portal-layout-styles'
    ])
  })

  it('given the scope selectors, when read, then they are the selectors the shell writes into styles', () => {
    expect([utils.portalLayoutStylesSheetId, utils.dynamicPortalLayoutStylesSheetId, utils.shellStylesSheetId]).toEqual(
      [
        '[data-style-id]:not([data-no-portal-layout-styles])',
        'body>:not([data-no-portal-layout-styles])',
        '[data-style-id="shell-ui"]'
      ]
    )
  })
})
