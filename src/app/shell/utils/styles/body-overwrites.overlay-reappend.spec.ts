import { dataStyleIdKey } from '@onecx/angular-utils'

import {
  appendOverlayContainer,
  createOverlayContainer,
  createStyledElement,
  resetBody,
  restoreBody,
  setStyleTrigger
} from './body-overwrites.fixtures'

describe('overlay container appended again', () => {
  beforeEach(resetBody)
  afterEach(restoreBody)

  it('given a container appended twice, when an overlay is added, then its own style data wins over the trigger', () => {
    const container = appendOverlayContainer()
    document.body.appendChild(container)
    setStyleTrigger('trigger|A')

    container.appendChild(createStyledElement('child|B'))

    expect(container.dataset[dataStyleIdKey]).toBe('child|B')
  })

  it('given one patched container, when another one is appended, then it gets the style data of its overlay', () => {
    appendOverlayContainer()
    const other = createOverlayContainer()
    document.body.appendChild(other)

    other.appendChild(createStyledElement('child|B'))

    expect(other.dataset[dataStyleIdKey]).toBe('child|B')
  })
})
