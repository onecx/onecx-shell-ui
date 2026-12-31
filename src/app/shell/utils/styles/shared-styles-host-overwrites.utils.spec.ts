import { DynamicAppId } from '@onecx/angular-webcomponents'
import {
  ensureAngularComponentStylesContainStyleId,
  MARKED_FOR_WRAPPING,
  SHELL_APP_ID
} from './shared-styles-host-overwrites.utils'
import type { MockInstance } from 'vitest'

type DynamicDocument = Document & {
  createElementFromSharedStylesHost: (context: { this: object | undefined }, tagName: string) => HTMLElement
}

const prefix = 'Expected to overwrite SharedStyleHost createElement method, but'

function createStyle(sharedStylesHost: object | undefined): HTMLElement {
  ensureAngularComponentStylesContainStyleId()
  return (document as DynamicDocument).createElementFromSharedStylesHost({ this: sharedStylesHost }, 'style')
}

describe('createElementFromSharedStylesHost', () => {
  let warning: MockInstance

  beforeEach(() => {
    document.body.innerHTML = ''
    warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    Reflect.deleteProperty(document, 'createElementFromSharedStylesHost')
    vi.restoreAllMocks()
  })

  it.each([undefined, {}])(
    'given the shared styles host %j without appId, when a style is created, then the missing appId is reported',
    (sharedStylesHost) => {
      const style = createStyle(sharedStylesHost)

      expect(style.tagName).toBe('STYLE')
      expect(style.dataset[MARKED_FOR_WRAPPING]).toBeUndefined()
      expect(warning.mock.calls).toEqual([[`${prefix} no appId found on context.`]])
    }
  )

  it('given an appId without element name, when a style is created, then the appId type is reported', () => {
    const style = createStyle({ appId: {} })

    expect(style.dataset[MARKED_FOR_WRAPPING]).toBeUndefined()
    expect(warning.mock.calls).toEqual([[`${prefix} appId is not instance of DynamicAppId.`]])
  })

  it.each([
    ['a plain string', SHELL_APP_ID],
    ['the DynamicAppId bootstrapModule wraps it in', new DynamicAppId(SHELL_APP_ID)]
  ])('given the APP_ID of the shell as %s, when a style is created, then nothing is marked or reported', (_, appId) => {
    const style = createStyle({ appId })

    expect(style.dataset[MARKED_FOR_WRAPPING]).toBeUndefined()
    expect(warning).not.toHaveBeenCalled()
  })

  it('given no element of the app, when a style is created, then the missing context element is reported', () => {
    const style = createStyle({ appId: { appElementName: 'ocx-missing' } })

    expect(style.dataset[MARKED_FOR_WRAPPING]).toBeUndefined()
    expect(warning.mock.calls).toEqual([
      [`${prefix} could not find context element for Angular component styles: ocx-missing`]
    ])
  })

  it('given an app element without style data, when a style is created, then the missing data is reported', () => {
    document.body.appendChild(document.createElement('ocx-unstyled'))

    const style = createStyle({ appId: { appElementName: 'ocx-unstyled' } })

    expect(style.dataset[MARKED_FOR_WRAPPING]).toBeUndefined()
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
