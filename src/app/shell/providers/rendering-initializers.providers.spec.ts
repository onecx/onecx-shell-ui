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

jest.mock('../initializers/mf-container.initializer', () => ({ shareMfContainer: jest.fn() }))
jest.mock('../initializers/style.initializer', () => ({ styleInitializer: jest.fn() }))
jest.mock('../utils/styles/style-changes-listener.utils', () => ({ styleChangesListenerInitializer: jest.fn() }))

const slots = { init: jest.fn() }
const images = { init: jest.fn() }
const configuration = {}
const appState = {}
const http = {}

beforeEach(async () => {
  jest.clearAllMocks()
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
