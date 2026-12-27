import { HttpClient } from '@angular/common/http'
import { ApplicationInitStatus } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { AppStateService, ConfigurationService } from '@onecx/angular-integration-interface'
import { SLOT_SERVICE } from '@onecx/angular-remote-components'

import { shareMfContainer } from '../initializers/mf-container.initializer'
import { styleInitializer } from '../initializers/style.initializer'
import { ImageRepositoryService } from '../services/image-repository.service'
import { styleChangesListenerInitializer } from '../utils/styles/style-changes-listener.utils'
import { provideRenderingInitializers } from './rendering-initializers.providers'

vi.mock('../initializers/mf-container.initializer', () => ({ shareMfContainer: vi.fn() }))
vi.mock('../initializers/style.initializer', () => ({ styleInitializer: vi.fn() }))
vi.mock('../utils/styles/style-changes-listener.utils', () => ({ styleChangesListenerInitializer: vi.fn() }))

const slots = { init: vi.fn() }
const images = { init: vi.fn() }
const configuration = {}
const appState = {}
const http = {}

beforeEach(async () => {
  vi.clearAllMocks()
  TestBed.configureTestingModule({
    providers: [
      provideRenderingInitializers(),
      { provide: SLOT_SERVICE, useValue: slots },
      { provide: ImageRepositoryService, useValue: images },
      { provide: ConfigurationService, useValue: configuration },
      { provide: AppStateService, useValue: appState },
      { provide: HttpClient, useValue: http }
    ]
  })
  await TestBed.inject(ApplicationInitStatus).donePromise
})

it('given the shell, when started, then slots and images are initialized', () => {
  expect(slots.init).toHaveBeenCalled()
  expect(images.init).toHaveBeenCalled()
})

it('given the shell, when started, then the styles are initialized with their collaborators', () => {
  expect(styleInitializer).toHaveBeenCalledWith(configuration, http, appState)
  expect(styleChangesListenerInitializer).toHaveBeenCalled()
})

it('given the shell, when started, then the module federation container is shared', () => {
  expect(shareMfContainer).toHaveBeenCalled()
})
