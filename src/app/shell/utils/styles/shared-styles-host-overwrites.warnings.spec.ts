import { ensureAngularComponentStylesContainStyleId, MARKED_FOR_WRAPPING } from './shared-styles-host-overwrites.utils'

type DynamicDocument = Document & {
  createElementFromSharedStylesHost: (
    context: { this: object | undefined },
    tagName: string,
    options?: ElementCreationOptions
  ) => HTMLElement
}

const prefix = 'Expected to overwrite SharedStyleHost createElement method, but'

function createStyle(sharedStylesHost: object | undefined): HTMLElement {
  ensureAngularComponentStylesContainStyleId()
  return (document as DynamicDocument).createElementFromSharedStylesHost({ this: sharedStylesHost }, 'style')
}

describe('createElementFromSharedStylesHost', () => {
  let warning: jest.Mock

  beforeEach(() => {
    document.body.innerHTML = ''
    warning = jest.fn()
    jest.spyOn(console, 'warn').mockImplementation(warning)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('given no shared styles host, when a style is created, then the missing appId is reported', () => {
    const style = createStyle(undefined)

    expect(style.tagName).toBe('STYLE')
    expect(style.dataset[MARKED_FOR_WRAPPING]).toBeUndefined()
    expect(warning.mock.calls).toEqual([[`${prefix} no appId found on context.`]])
  })

  it('given an appId without element name, when a style is created, then the appId type is reported', () => {
    createStyle({ appId: {} })

    expect(warning.mock.calls).toEqual([[`${prefix} appId is not instance of DynamicAppId.`]])
  })

  it('given no element of the app, when a style is created, then the missing context element is reported', () => {
    createStyle({ appId: { appElementName: 'ocx-missing' } })

    expect(warning.mock.calls).toEqual([
      [`${prefix} could not find context element for Angular component styles: ocx-missing`]
    ])
  })

  it('given an app element without style data, when a style is created, then the missing data is reported', () => {
    document.body.appendChild(document.createElement('ocx-unstyled'))

    createStyle({ appId: { appElementName: 'ocx-unstyled' } })

    expect(warning.mock.calls).toEqual([
      [`${prefix} could not find style data for Angular component styles in context element: ocx-unstyled`]
    ])
  })

  it('given a styled app element, when a style is created, then it is marked without a warning', () => {
    const app = document.createElement('ocx-styled')
    app.dataset['styleId'] = 'product|app'
    document.body.appendChild(app)

    const style = createStyle({ appId: { appElementName: 'ocx-styled' } })

    expect(style.dataset[MARKED_FOR_WRAPPING]).toBe('product|app')
    expect(style).toHaveProperty('onecx.markers', ['ensureAngularComponentStylesContainStyleId'])
    expect(warning).not.toHaveBeenCalled()
  })
})
