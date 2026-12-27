import { TestBed } from '@angular/core/testing'
import { SLOT_SERVICE } from '@onecx/angular-remote-components'

import { BASE_PATH } from '../../shared/generated'
import { bootShell, settle } from '../services/shell-boot.harness'
import { provideShellStartup } from './startup.providers'

const originalAppendChild = HTMLElement.prototype.appendChild

// lazily imported initializer code must not run after the test environment is gone
afterEach(() => vi.dynamicImportSettled())

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined))

afterEach(() => {
  HTMLElement.prototype.appendChild = originalAppendChild
  vi.restoreAllMocks()
})

const boot = () => bootShell({ providers: [provideShellStartup()] })

it('given the shell, when started, then data and rendering are initialized', () => {
  const shell = boot()

  expect(shell.configuration.init).toHaveBeenCalled()
  expect(shell.slots.init).toHaveBeenCalled()
})

it('given the shell, when an icon is requested, then it is loaded for the current theme', async () => {
  const shell = boot()
  await shell.theme$.publish({ name: 'dark' })

  await shell.iconService.iconTopic.publish({ type: 'IconRequested', name: 'home' })
  await new Promise((resolve) => setTimeout(resolve, 150))

  expect(shell.requests('icons')).toHaveLength(1)
})

it('given the shell, when started, then user interactions are watched for the navigation focus', async () => {
  const listen = vi.spyOn(document, 'addEventListener')

  boot()
  await settle()

  expect(listen).toHaveBeenCalledWith('keydown', expect.any(Function), true)
})

it('given the shell, when configured, then remote components use the slot service and the shell backend', () => {
  const shell = boot()

  expect(TestBed.inject(SLOT_SERVICE)).toBe(shell.slots)
  expect(TestBed.inject(BASE_PATH)).toBe('./shell-bff')
})
