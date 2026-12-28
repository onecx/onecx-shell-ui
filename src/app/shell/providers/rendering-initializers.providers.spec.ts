import { provideRenderingInitializers } from './rendering-initializers.providers'
import { bootShell } from '../services/shell-boot.harness'

const originalAppendChild = HTMLElement.prototype.appendChild

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined))

afterEach(() => {
  HTMLElement.prototype.appendChild = originalAppendChild
  vi.restoreAllMocks()
})

// registered after the cleanup, so it runs before it: lazily imported initializer code must not patch what was restored
afterEach(() => vi.dynamicImportSettled())

const boot = () => bootShell({ providers: [provideRenderingInitializers()] })

it('given the shell, when started, then slots are initialized and the federation container is shared', () => {
  const shell = boot()

  expect(shell.slots.init).toHaveBeenCalled()
  expect(window.onecxWebpackContainer).toBe(__FEDERATION__)
})

it('given the shell, when started, then its styles are requested', async () => {
  const shell = boot()

  // matching removes a request, so collect them; the first use of the lazy import takes long
  const requests: unknown[] = []
  await vi.waitFor(
    () => {
      requests.push(...shell.requests('style-manifest.json'))
      expect(requests).toHaveLength(2)
    },
    { timeout: 20_000 }
  )
})

it('given the shell, when started, then style changes in the head are observed', async () => {
  const observe = vi.spyOn(MutationObserver.prototype, 'observe')

  boot()
  // the listener is imported lazily
  await vi.dynamicImportSettled()

  expect(observe).toHaveBeenCalledWith(document.head, { childList: true })
})

it('given a theme, when started, then its images are published', async () => {
  const shell = boot()
  const published = vi.fn()
  shell.imageRepository.imageRepositoryTopic.subscribe(published)
  await shell.theme$.publish({ name: 'dark' })

  shell.requests('themes/dark/images')[0].flush({ types: ['logo'] })

  await vi.waitFor(() =>
    expect(published).toHaveBeenCalledWith({
      images: { logo: '/shell-bff/workspaceConfig/themes/dark/images/logo' }
    })
  )
})
