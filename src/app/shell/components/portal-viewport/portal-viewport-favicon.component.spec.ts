import { of } from 'rxjs'

import { createViewport } from './portal-viewport.harness'

const THEME_WITH_URL = { name: 'theme', faviconUrl: '/favicon' }

const givenFileReaderLoads = (event: object) =>
  jest.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (this: FileReader) {
    this.onload?.(event as ProgressEvent<FileReader>)
  })

const whenFaviconIsProcessed = () => new Promise((resolve) => setTimeout(resolve, 0))

const iconLinks = () => document.head.querySelectorAll("link[rel~='icon']")

const iconHref = () => document.querySelector("link[rel~='icon']")?.getAttribute('href')

const givenIconLink = (href: string) => {
  document.head.insertAdjacentHTML('beforeend', `<link rel="icon" href="${href}">`)
}

describe('PortalViewportComponent favicon', () => {
  beforeEach(() => {
    iconLinks().forEach((link) => link.remove())
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('given a theme with favicon URL, when the viewport is created, then the loaded icon is linked', async () => {
    givenFileReaderLoads({ target: { result: 'data:image/png;base64,icon' } })

    const { get } = createViewport({ theme: THEME_WITH_URL, httpFavicon: of(new Blob(['icon'])) })
    await whenFaviconIsProcessed()

    expect(get).toHaveBeenCalledWith('/favicon', { responseType: 'blob' })
    expect(iconHref()).toBe('data:image/png;base64,icon')
  })

  it('given an existing icon link, when the favicon is loaded, then the link is reused', async () => {
    givenIconLink('old')
    givenFileReaderLoads({ target: { result: 'data:image/png;base64,updated' } })

    createViewport({ theme: THEME_WITH_URL, httpFavicon: of(new Blob(['icon'])) })
    await whenFaviconIsProcessed()

    expect(iconLinks()).toHaveLength(1)
    expect(iconHref()).toBe('data:image/png;base64,updated')
  })

  it('given a theme without favicon URL, when a workspace favicon exists, then it is linked', async () => {
    givenFileReaderLoads({ target: { result: 'data:image/png;base64,workspace' } })
    const getThemeFaviconByName = jest.fn(() => of(new Blob(['icon'])))

    createViewport({ theme: { name: 'plain' }, workspaceConfig: { getThemeFaviconByName } })
    await whenFaviconIsProcessed()

    expect(getThemeFaviconByName).toHaveBeenCalledWith('plain')
    expect(iconHref()).toBe('data:image/png;base64,workspace')
  })

  it('given a theme without favicon, when the workspace has none either, then the icon is kept', async () => {
    givenIconLink('old')
    const getThemeFaviconByName = jest.fn(() => of(undefined))

    const { get } = createViewport({ theme: { name: 'plain' }, workspaceConfig: { getThemeFaviconByName } })
    await whenFaviconIsProcessed()

    expect(iconHref()).toBe('old')
    expect(get).not.toHaveBeenCalled()
  })

  it('given no workspace config service, when a theme without favicon URL is used, then the icon is kept', async () => {
    givenIconLink('old')

    const { get } = createViewport({ theme: { name: 'plain' }, workspaceConfig: null })
    await whenFaviconIsProcessed()

    expect(iconHref()).toBe('old')
    expect(get).not.toHaveBeenCalled()
  })

  it('given a theme without name, when the viewport is created, then an empty name is looked up', () => {
    const getThemeFaviconByName = jest.fn(() => of())

    createViewport({ theme: {}, workspaceConfig: { getThemeFaviconByName } })

    expect(getThemeFaviconByName).toHaveBeenCalledWith('')
  })

  it('given a file reader without result, when the favicon is loaded, then no icon URL is set', async () => {
    givenFileReaderLoads({ target: { result: null } })

    createViewport({ theme: THEME_WITH_URL, httpFavicon: of(new Blob(['icon'])) })
    await whenFaviconIsProcessed()

    expect(iconLinks()).toHaveLength(1)
    expect(iconHref()).toBeNull()
  })

  it('given a load event without target, when the favicon is loaded, then no icon URL is set', async () => {
    givenFileReaderLoads({ target: null })

    createViewport({ theme: THEME_WITH_URL, httpFavicon: of(new Blob(['icon'])) })
    await whenFaviconIsProcessed()

    expect(iconLinks()).toHaveLength(1)
    expect(iconHref()).toBeNull()
  })
})
