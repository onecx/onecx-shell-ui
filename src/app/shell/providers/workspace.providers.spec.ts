import { ApplicationInitStatus } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'
import { AppStateService, ThemeService } from '@onecx/angular-integration-interface'

import { applyThemeVariables } from '../initializers/theme-variables.utils'
import { urlChangeListenerInitializer } from '../initializers/url-change-listener.initializer'
import { workspaceConfigInitializer } from '../utils/workspace-config-initializer'
import { provideWorkspace } from './workspace.providers'

vi.mock('../initializers/theme-variables.utils', () => ({ applyThemeVariables: vi.fn() }))
vi.mock('../initializers/url-change-listener.initializer', () => ({ urlChangeListenerInitializer: vi.fn() }))
vi.mock('../utils/workspace-config-initializer', () => ({ workspaceConfigInitializer: vi.fn() }))

const router = {}
const appState = {}
const themeService = {}
const topic = {} as any
const onRoutesReady = vi.fn()

beforeEach(async () => {
  vi.mocked(urlChangeListenerInitializer).mockReturnValue(onRoutesReady)
  TestBed.configureTestingModule({
    providers: [
      provideWorkspace(topic),
      { provide: Router, useValue: router },
      { provide: AppStateService, useValue: appState },
      { provide: ThemeService, useValue: themeService }
    ]
  })
  await TestBed.inject(ApplicationInitStatus).donePromise
})

it('given the shell, when started, then the workspace is loaded with the url change listener', () => {
  expect(urlChangeListenerInitializer).toHaveBeenCalledWith(router, appState, topic)
  expect(workspaceConfigInitializer).toHaveBeenCalledWith(onRoutesReady, expect.any(Function))
})

it('given a workspace theme, when applied, then the theme variables are set through the theme service', async () => {
  const [, applyTheme] = vi.mocked(workspaceConfigInitializer).mock.calls[0]

  await applyTheme({ name: 'dark' })

  expect(applyThemeVariables).toHaveBeenCalledWith(themeService, { name: 'dark' })
})
