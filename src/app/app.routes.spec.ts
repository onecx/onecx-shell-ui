import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { loadRemote } from '@module-federation/enhanced/runtime'
import { TranslateModule } from '@ngx-translate/core'
import { appRoutes, internalShellRoute } from './app.routes'
import { allPreloaders, angular18Preloader, angular22Preloader } from './shell/utils/preloader.utils'

vi.mock('@module-federation/enhanced/runtime', () => ({ registerRemotes: vi.fn(), loadRemote: vi.fn() }))

describe('app routes', () => {
  it('given the shell routes, when their modules are loaded, then every route has one', async () => {
    const modules = await Promise.all(appRoutes.map((route) => route.loadChildren?.()))

    expect(appRoutes.map((route) => route.path)).toEqual([
      'portal-initialization-error-page',
      'remote-loading-error-page',
      `${internalShellRoute}/about-shell`
    ])
    expect(modules).toEqual([expect.any(Function), expect.any(Function), expect.any(Function)])
  })

  it.each([
    ['portal-initialization-error-page', 'PAGE_TITLES.INITIALIZATION_ERROR'],
    ['remote-loading-error-page', 'PAGE_TITLES.ERROR'],
    [`${internalShellRoute}/about-shell`, 'PAGE_TITLES.ABOUT']
  ])('given the %s route, when read, then it carries a shell translation key', (path, title) => {
    expect(appRoutes.find((route) => route.path === path)?.title).toBe(title)
  })
})

describe('about page route', () => {
  const federation = globalThis as any
  const originalFederation = federation.__FEDERATION__

  beforeEach(() => {
    window.onecxPreloaders = {}
    federation.__FEDERATION__ = { __INSTANCES__: [{ name: 'onecx_shell_ui', shareScopeMap: {} }] }
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()], providers: [provideRouter(appRoutes)] })
  })

  afterEach(() => {
    federation.__FEDERATION__ = originalFederation
    vi.restoreAllMocks()
  })

  function registerAngularOnLoad(failingPreloader?: string) {
    vi.mocked(loadRemote).mockImplementation(async (id) => {
      const preloader = allPreloaders.find(({ name }) => id.startsWith(`${name}/`))
      if (!preloader || preloader.name === failingPreloader) throw new Error(`Unavailable remote: ${id}`)
      const major = /^angular-(\d+)$/.exec(preloader.windowKey)?.[1]
      if (major) {
        const scopes = federation.__FEDERATION__.__INSTANCES__[0].shareScopeMap
        scopes[preloader.shareScope] ??= { '@angular/core': {} }
        scopes[preloader.shareScope]['@angular/core'][`${major}.0.0`] = { from: `onecx-angular-${major}-loader` }
      }
      window.onecxPreloaders[preloader.windowKey] = true
      return {}
    })
  }

  async function openAboutPage() {
    const harness = await RouterTestingHarness.create()
    await harness.navigateByUrl(`/${internalShellRoute}/about-shell`)
    return harness.routeNativeElement?.textContent
  }

  it('given no loaded preloader, when opened, then every supported Angular version is listed', async () => {
    registerAngularOnLoad()

    const text = await openAboutPage()

    expect(text).toEqual(expect.stringContaining('18.0.0'))
    expect(text).toEqual(expect.stringContaining('19.0.0'))
    expect(text).toEqual(expect.stringContaining('20.0.0'))
    expect(text).toEqual(expect.stringContaining('21.0.0'))
    expect(text).toEqual(expect.stringContaining('22.0.0'))
  })

  it('given preloaders the workspace did not need, when opened, then their versions are listed', async () => {
    registerAngularOnLoad()
    window.onecxPreloaders[angular22Preloader.windowKey] = true

    expect(await openAboutPage()).toContain('18.0.0')
  })

  it('given an unavailable preloader, when opened, then the other versions are listed', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    registerAngularOnLoad(angular18Preloader.name)

    const text = await openAboutPage()

    expect(text).not.toContain('18.0.0')
    expect(text).toContain('19.0.0')
  })
})
