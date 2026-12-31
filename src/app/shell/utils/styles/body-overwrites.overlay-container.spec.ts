import { dataNoPortalLayoutStylesKey, dataStyleIdKey } from '@onecx/angular-utils'

import { appendOverlayContainer, createStyledElement, resetBody, restoreBody } from './body-overwrites.fixtures'

describe('style data of the overlay container', () => {
  beforeEach(resetBody)
  afterEach(restoreBody)

  it('given an overlay without portal layout styles, when an overlay of another app is added, then only its data remains', () => {
    const container = appendOverlayContainer()
    container.appendChild(createStyledElement('productA|appA', { noPortalLayoutStyles: true }))

    container.appendChild(createStyledElement('productB|appB'))

    expect(container.dataset[dataStyleIdKey]).toBe('productB|appB')
    expect(container.dataset[dataNoPortalLayoutStylesKey]).toBeUndefined()
  })

  it('given a styled overlay container, when an element without style data is added, then the data is kept', () => {
    const container = appendOverlayContainer()
    container.appendChild(createStyledElement('productA|appA'))

    container.appendChild(document.createElement('div'))

    expect(container.dataset[dataStyleIdKey]).toBe('productA|appA')
  })
})
