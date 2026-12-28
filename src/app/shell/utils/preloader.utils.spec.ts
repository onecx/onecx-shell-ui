import * as moduleFederation from '@module-federation/enhanced/runtime'

import {
  allPreloaders,
  loadPreloaderModule,
  angular21Preloader,
  angular22Preloader,
  angular18Preloader,
  angular19Preloader,
  angular20Preloader,
  react19Preloader,
  selectRequiredPreloaders
} from './preloader.utils'

vi.mock('@module-federation/enhanced/runtime', () => ({
  registerRemotes: vi.fn(),
  loadRemote: vi.fn().mockResolvedValue('MockModule')
}))

const mockPreloader = {
  name: 'mock-preloader',
  relativeRemoteEntryUrl: 'mock/remoteEntry.js',
  windowKey: 'mock-key',
  exposedModule: 'MockModule',
  shareScope: 'default'
}

beforeEach(() => {
  vi.clearAllMocks()
  window.onecxPreloaders = {}
  vi.mocked(moduleFederation.loadRemote).mockImplementation(async () => {
    window.onecxPreloaders['mock-key'] = true
    return 'MockModule'
  })
})

describe('selectRequiredPreloaders', () => {
  it('given the default scope, when selecting, then all preloaders sharing it are returned', () => {
    expect(selectRequiredPreloaders([{ shareScope: 'default' }], [])).toEqual([
      angular18Preloader,
      angular19Preloader,
      angular20Preloader
    ])
  })

  it('given explicit scopes, when selecting, then each maps to its preloader', () => {
    expect(
      selectRequiredPreloaders(
        [{ shareScope: 'angular_21' }, { shareScope: 'angular_22' }],
        [{ shareScope: 'react_19' }]
      )
    ).toEqual([angular21Preloader, angular22Preloader, react19Preloader])
  })

  it('given scopes shared by routes and components, when selecting, then each preloader appears once', () => {
    expect(
      selectRequiredPreloaders(
        [{ shareScope: 'angular_21' }],
        [{ shareScope: 'angular_21' }, { shareScope: 'angular_22' }]
      )
    ).toEqual([angular21Preloader, angular22Preloader])
  })

  it.each([undefined, 'unknown'])(
    'given the scope %s, when selecting, then all preloaders are returned',
    (shareScope) => {
      expect(selectRequiredPreloaders([{ shareScope }], [])).toEqual(allPreloaders)
    }
  )

  it('given a changed fallback result, when selecting again, then the fallback is still complete', () => {
    const count = allPreloaders.length
    selectRequiredPreloaders([{ shareScope: undefined }], []).pop()

    expect(selectRequiredPreloaders([{ shareScope: undefined }], [])).toHaveLength(count)
  })

  it('given a workspace without remotes, when selecting, then no preloader is returned', () => {
    expect(selectRequiredPreloaders([], [])).toEqual([])
  })
})

describe('preloader definitions', () => {
  it('given the Angular 22 preloader, when read, then it uses the angular_22 share scope', () => {
    expect(angular22Preloader).toEqual({
      name: 'angular-22-preloader',
      relativeRemoteEntryUrl: 'pre_loaders/onecx-angular-22-loader/mf-manifest.json',
      windowKey: 'angular-22',
      exposedModule: 'Angular22Loader',
      shareScope: 'angular_22'
    })
  })

  it.each([
    [angular18Preloader, 'angular-18-preloader'],
    [angular19Preloader, 'angular-19-preloader'],
    [angular20Preloader, 'angular-20-preloader'],
    [angular21Preloader, 'angular-21-preloader'],
    [react19Preloader, 'react-19-preloader']
  ])('given a preloader, when read, then its name is %s', (preloader, name) => {
    expect(preloader.name).toBe(name)
  })

  it('given the Angular 21 and 22 preloaders, when compared, then their share scopes are isolated', () => {
    expect(angular21Preloader.shareScope).toBe('angular_21')
    expect(angular22Preloader.shareScope).toBe('angular_22')
    expect(angular21Preloader.shareScope).not.toBe(angular22Preloader.shareScope)
  })
})

describe('loading ready or in-flight preloaders', () => {
  it('given no preloader registry yet, when loaded, then it is created', async () => {
    delete (window as Partial<Window>).onecxPreloaders

    await loadPreloaderModule(mockPreloader)

    expect(window.onecxPreloaders).toEqual({ 'mock-key': true })
  })

  it('given a ready preloader, when loaded, then it is not requested again', async () => {
    window.onecxPreloaders['mock-key'] = true

    await loadPreloaderModule(mockPreloader)

    expect(moduleFederation.registerRemotes).not.toHaveBeenCalled()
    expect(moduleFederation.loadRemote).not.toHaveBeenCalled()
  })

  it('given an in-flight load, when loaded again, then both wait for the same remote', async () => {
    let resolveRemote!: (value: string) => void
    const remoteLoad = new Promise<string>((resolve) => {
      resolveRemote = resolve
    })
    vi.mocked(moduleFederation.loadRemote).mockReturnValue(remoteLoad)

    const firstLoad = loadPreloaderModule(mockPreloader)
    window.onecxPreloaders['mock-key'] = true
    const secondLoad = loadPreloaderModule(mockPreloader)
    expect(secondLoad).toBe(firstLoad)
    let resolved = false
    void firstLoad.then(() => (resolved = true))

    await Promise.resolve()
    expect(resolved).toBe(false)
    resolveRemote('MockModule')
    await Promise.all([firstLoad, secondLoad])
    expect(resolved).toBe(true)
  })
})

/** The registration a loaded preloader leaves behind, relative to the deployment path `path`. */
function registeredPreloader(path: string) {
  return [
    {
      type: 'module',
      entry: `${path}${mockPreloader.relativeRemoteEntryUrl}`,
      name: mockPreloader.name,
      shareScope: mockPreloader.shareScope
    }
  ]
}

it('given a base element, when loaded, then the preloader is registered relative to it', async () => {
  const element = document.createElement('base')
  element.href = '/base/'
  document.head.prepend(element)

  try {
    await loadPreloaderModule(mockPreloader)

    expect(moduleFederation.registerRemotes).toHaveBeenCalledWith(registeredPreloader('/base/'))
    expect(moduleFederation.loadRemote).toHaveBeenCalledWith(`${mockPreloader.name}/${mockPreloader.exposedModule}`)
  } finally {
    element.remove()
  }
})

it('given no base element, when loaded, then the preloader is registered relative to the root', async () => {
  await loadPreloaderModule(mockPreloader)

  expect(moduleFederation.registerRemotes).toHaveBeenCalledWith(registeredPreloader('/'))
  expect(moduleFederation.loadRemote).toHaveBeenCalledWith(`${mockPreloader.name}/${mockPreloader.exposedModule}`)
})

describe('preloader failures', () => {
  it('given a failing remote, when loaded, then it rejects and is not marked ready', async () => {
    const failure = new Error('preloader unavailable')
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.mocked(moduleFederation.loadRemote).mockRejectedValue(failure)

    await expect(loadPreloaderModule(mockPreloader)).rejects.toBe(failure)
    expect(window.onecxPreloaders['mock-key']).toBeUndefined()
    expect(warning).toHaveBeenCalledWith('Could not load preloader: mock-key')
    expect(error).toHaveBeenCalledWith(failure)
    warning.mockRestore()
    error.mockRestore()
  })

  it('given a remote without readiness signal, when loaded, then it rejects', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.mocked(moduleFederation.loadRemote).mockResolvedValue('MockModule')

    await expect(loadPreloaderModule({ ...mockPreloader, windowKey: 'not-ready-key' })).rejects.toThrow(
      'Preloader did not report readiness: not-ready-key'
    )
    expect(window.onecxPreloaders['not-ready-key']).toBeUndefined()
    error.mockRestore()
  })
})
