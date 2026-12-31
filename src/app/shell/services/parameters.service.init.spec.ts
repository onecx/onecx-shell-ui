import { TestBed } from '@angular/core/testing'
import { of, throwError } from 'rxjs'

import { AppStateService, RemoteComponentsService } from '@onecx/angular-integration-interface'
import { ParametersTopic, ParametersTopicPayload } from '@onecx/integration-interface'

import { ParameterBffService } from 'src/app/shared/generated'
import { ParametersService } from './parameters.service'

const workspace = { routes: [{ productName: 'product1', appId: 'appId1' }] }
const error = new Error('unavailable')

let published: ParametersTopicPayload[]
const log = () => vi.mocked(console.error)

function initialize(currentWorkspace$ = of(workspace)) {
  TestBed.configureTestingModule({
    providers: [
      { provide: AppStateService, useValue: { currentWorkspace$: { asObservable: () => currentWorkspace$ } } },
      { provide: RemoteComponentsService, useValue: { remoteComponents$: { asObservable: () => of({}) } } },
      { provide: ParameterBffService, useValue: { getParameters: () => throwError(() => error) } }
    ]
  })
  TestBed.inject(ParametersService).initialize()
}

beforeEach(() => {
  localStorage.clear()
  published = []
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(ParametersTopic.prototype, 'publish').mockImplementation(async (payload) => {
    published.push(payload)
  })
})

afterEach(() => vi.restoreAllMocks())

it('given the parameter request fails, when initialized, then the error is logged', async () => {
  initialize()

  await vi.waitFor(() => expect(log()).toHaveBeenCalledWith('Unable to load the parameters', error))
})

it('given the parameter request fails, when initialized, then subscribers are answered without parameters', async () => {
  initialize()

  await vi.waitFor(() => expect(published).toEqual([{ parameters: [] }]))
  expect(localStorage.getItem('onecx-parameters-cache')).toBeNull()
})

it('given the workspace cannot be read, when initialized, then the error is logged', async () => {
  initialize(throwError(() => error))

  await vi.waitFor(() => expect(log()).toHaveBeenCalledWith('Unable to initialize the parameters', error))
})
