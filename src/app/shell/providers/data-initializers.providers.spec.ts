import { ApplicationInitStatus } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'
import { AppStateService, ConfigurationService, UserService } from '@onecx/angular-integration-interface'

import { UserProfileBffService } from '../../shared/generated'
import { userProfileInitializer } from '../initializers/user-profile.initializer'
import { PermissionProxyService } from '../services/permission-proxy.service'
import { dynamicContentInitializer } from '../utils/styles/dynamic-content-initializer.utils'
import { provideDataInitializers } from './data-initializers.providers'

jest.mock('../initializers/user-profile.initializer', () => ({ userProfileInitializer: jest.fn() }))
jest.mock('../utils/styles/dynamic-content-initializer.utils', () => ({ dynamicContentInitializer: jest.fn() }))

const permissionProxy = { init: jest.fn() }
const configuration = { init: jest.fn() }
const router = { events: {} }
const userProfileBffService = {}
const userService = {}
const appState = {}

beforeEach(async () => {
  jest.clearAllMocks()
  TestBed.configureTestingModule({
    providers: [
      provideDataInitializers(),
      { provide: PermissionProxyService, useValue: permissionProxy },
      { provide: ConfigurationService, useValue: configuration },
      { provide: Router, useValue: router },
      { provide: UserProfileBffService, useValue: userProfileBffService },
      { provide: UserService, useValue: userService },
      { provide: AppStateService, useValue: appState }
    ]
  })
  await TestBed.inject(ApplicationInitStatus).donePromise
})

it('given the shell, when started, then permissions and configuration are initialized', () => {
  expect(permissionProxy.init).toHaveBeenCalled()
  expect(configuration.init).toHaveBeenCalled()
  expect(dynamicContentInitializer).toHaveBeenCalledWith(configuration, router.events)
})

it('given the shell, when started, then the user profile is initialized with its collaborators', () => {
  expect(userProfileInitializer).toHaveBeenCalledWith({
    userProfileBffService,
    userService,
    appStateService: appState,
    router
  })
})
