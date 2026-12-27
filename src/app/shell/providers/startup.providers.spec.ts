import { ApplicationInitStatus } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { SLOT_SERVICE, SlotService } from '@onecx/angular-remote-components'

import { BASE_PATH } from '../../shared/generated'
import { ShellIconLoaderService } from '../services/icon-loader.service'
import { NavigationFocusService } from '../services/navigation-focus.service'
import { provideDataInitializers } from './data-initializers.providers'
import { provideRenderingInitializers } from './rendering-initializers.providers'
import { provideShellStartup } from './startup.providers'

jest.mock('./data-initializers.providers', () => ({ provideDataInitializers: jest.fn(() => []) }))
jest.mock('./rendering-initializers.providers', () => ({ provideRenderingInitializers: jest.fn(() => []) }))

const icons = { init: jest.fn() }
const navigationFocus = { init: jest.fn() }
const slots = {}

beforeEach(async () => {
  jest.clearAllMocks()
  TestBed.configureTestingModule({
    providers: [
      provideShellStartup(),
      { provide: SlotService, useValue: slots },
      { provide: ShellIconLoaderService, useValue: icons },
      { provide: NavigationFocusService, useValue: navigationFocus }
    ]
  })
  await TestBed.inject(ApplicationInitStatus).donePromise
})

it('given the shell, when started, then data, rendering, icons and navigation focus are initialized', () => {
  expect(provideDataInitializers).toHaveBeenCalled()
  expect(provideRenderingInitializers).toHaveBeenCalled()
  expect(icons.init).toHaveBeenCalled()
  expect(navigationFocus.init).toHaveBeenCalled()
})

it('given the shell, when configured, then remote components use the slot service and the shell backend', () => {
  expect(TestBed.inject(SLOT_SERVICE)).toBe(slots)
  expect(TestBed.inject(BASE_PATH)).toBe('./shell-bff')
})
