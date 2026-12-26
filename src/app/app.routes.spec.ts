import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { loadRemote } from '@module-federation/enhanced/runtime'
import { TranslateModule } from '@ngx-translate/core'
import { appRoutes, internalShellRoute } from './app.routes'
import { allPreloaders, angular18Preloader, angular22Preloader } from './shell/utils/preloader.utils'

jest.mock('@module-federation/enhanced/runtime', () => ({ registerRemotes: jest.fn(), loadRemote: jest.fn() }))

describe('app routes', () => {
  it('loads each lazy route module and exposes the internal shell route', async () => {
    const modules = await Promise.all(
      appRoutes.map((route) => {
        if (typeof route.loadChildren !== 'function') {
          throw new Error(`Route ${route.path} does not have a lazy module`)
        }
        return route.loadChildren()
      })
    )

    expect(appRoutes.map((route) => route.path)).toEqual([
      'portal-initialization-error-page',
      'remote-loading-error-page',
      `${internalShellRoute}/about-shell`
    ])
    expect(modules).toEqual([expect.any(Function), expect.any(Function), expect.any(Function)])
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
    jest.restoreAllMocks()
  })

  function registerAngularOnLoad(failingPreloader?: string) {
    jest.mocked(loadRemote).mockImplementation(async (id) => {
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

  it('lists every supported Angular version when no preloader was loaded before', async () => {
    registerAngularOnLoad()

    const text = await openAboutPage()

    for (const major of [18, 19, 20, 21, 22]) expect(text).toContain(`${major}.0.0`)
  })

  it('lists the versions of preloaders that the current workspace did not need', async () => {
    registerAngularOnLoad()
    window.onecxPreloaders[angular22Preloader.windowKey] = true

    expect(await openAboutPage()).toContain('18.0.0')
  })

  it('still opens when a preloader is unavailable', async () => {
    jest.spyOn(console, 'warn').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    registerAngularOnLoad(angular18Preloader.name)

    const text = await openAboutPage()

    expect(text).not.toContain('18.0.0')
    expect(text).toContain('19.0.0')
  })
})
