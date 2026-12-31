import { TestBed } from '@angular/core/testing'
import { of, throwError } from 'rxjs'

import { FakeTopic } from '@onecx/accelerator'
import { ImageRepositoryService as ImageRepositoryInterface, ThemeService } from '@onecx/angular-integration-interface'

import { WorkspaceConfigBffService } from 'src/app/shared/generated'
import { ImageRepositoryService } from './image-repository.service'
import type { MockInstance } from 'vitest'

type ImageRepository = { images: Record<string, string> }

const imagePath = (type: string) => `/shell-bff/workspaceConfig/themes/dark/images/${type}`

describe('ImageRepositoryService', () => {
  const getAvailableImageTypes = vi.fn()
  let published: ImageRepository[]
  let logError: MockInstance

  const init = (theme: { name?: string } = { name: 'dark' }) => {
    const imageRepositoryTopic = new FakeTopic<ImageRepository>()
    imageRepositoryTopic.subscribe((repository) => published.push(repository))
    TestBed.configureTestingModule({
      providers: [
        ImageRepositoryService,
        { provide: ImageRepositoryInterface, useValue: { imageRepositoryTopic } },
        { provide: ThemeService, useValue: { currentTheme$: of(theme) } },
        { provide: WorkspaceConfigBffService, useValue: { getAvailableImageTypes } }
      ]
    })
    TestBed.inject(ImageRepositoryService).init()
  }

  beforeEach(() => {
    published = []
    getAvailableImageTypes.mockReset().mockReturnValue(of({ types: ['logo', 'previewIcon'] }))
    logError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('given a current theme, when initialized, then the image types of that theme are requested', () => {
    init()

    expect(getAvailableImageTypes).toHaveBeenCalledWith('dark')
  })

  it('given available image types, when initialized, then an image path per type is published', () => {
    init()

    expect(published).toEqual([{ images: { logo: imagePath('logo'), previewIcon: imagePath('previewIcon') } }])
  })

  it('given a theme name with reserved characters, when initialized, then name and type are URL-encoded', () => {
    getAvailableImageTypes.mockReturnValue(of({ types: ['logo', 'a/b?c'] }))

    init({ name: 'A#1 x?y' })

    const path = '/shell-bff/workspaceConfig/themes/A%231%20x%3Fy/images/'
    expect(published).toEqual([{ images: { logo: `${path}logo`, 'a/b?c': `${path}a%2Fb%3Fc` } }])
  })

  it('given no image types, when initialized, then an empty image repository is published', () => {
    getAvailableImageTypes.mockReturnValue(of({ types: [] }))

    init()

    expect(published).toEqual([{ images: {} }])
    expect(logError).not.toHaveBeenCalled()
  })

  it.each([
    ['no response body', undefined],
    ['no type list', {}],
    ['a type list that is not an array', { types: 'logo' }]
  ])('given the backend returns %s, when initialized, then it is logged and nothing is listed', (_, response) => {
    getAvailableImageTypes.mockReturnValue(of(response))

    init()

    expect(published).toEqual([{ images: {} }])
    expect(logError).toHaveBeenCalledWith('Error: No available image types', expect.any(Error))
  })

  it('given the backend fails, when initialized, then it is logged and an empty repository is published', () => {
    const error = new Error('fail')
    getAvailableImageTypes.mockReturnValue(throwError(() => error))

    init()

    expect(published).toEqual([{ images: {} }])
    expect(logError).toHaveBeenCalledWith('Error: fail', error)
  })

  it('given a theme without name, when initialized, then it is logged and nothing is published', () => {
    init({})

    expect(published).toEqual([])
    expect(getAvailableImageTypes).not.toHaveBeenCalled()
    expect(logError).toHaveBeenCalledWith('Theme name is missing')
  })
})
