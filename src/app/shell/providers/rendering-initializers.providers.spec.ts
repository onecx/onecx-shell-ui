import { provideRenderingInitializers } from './rendering-initializers.providers'
import { bootShell, settle } from '../services/shell-boot.harness'

const originalAppendChild = HTMLElement.prototype.appendChild

// lazily imported initializer code must not run after the test environment is gone
afterEach(() => vi.dynamicImportSettled())

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined))

afterEach(() => {
  HTMLElement.prototype.appendChild = originalAppendChild
  vi.restoreAllMocks()
})

const boot = () => bootShell({ providers: [provideRenderingInitializers()] })

it('given the shell, when started, then slots are initialized and the federation container is shared', () => {
  const shell = boot()

  expect(shell.slots.init).toHaveBeenCalled()
  expect(window.onecxWebpackContainer).toBe(__FEDERATION__)
})

it('given the shell, when started, then its styles are requested', async () => {
  const shell = boot()
  await settle()

  expect(shell.requests('style-manifest.json')).toHaveLength(2)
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
  await settle()

  expect(published).toHaveBeenCalledWith({
    images: { logo: '/shell-bff/workspaceConfig/themes/dark/images/logo' }
  })
})
