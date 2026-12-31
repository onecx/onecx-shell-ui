import { TestBed } from '@angular/core/testing'
import { throwError } from 'rxjs'

import { AppStateService, RemoteComponentsService } from '@onecx/angular-integration-interface'

import { ParameterBffService } from 'src/app/shared/generated'
import { ParametersService } from './parameters.service'

afterEach(() => vi.restoreAllMocks())

it('given the workspace cannot be read, when initialized, then the error is logged', async () => {
  const error = new Error('no workspace')
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const currentWorkspace$ = { asObservable: () => throwError(() => error) }
  TestBed.configureTestingModule({
    providers: [
      { provide: AppStateService, useValue: { currentWorkspace$ } },
      { provide: RemoteComponentsService, useValue: {} },
      { provide: ParameterBffService, useValue: {} }
    ]
  })

  TestBed.inject(ParametersService).initialize()

  await vi.waitFor(() => expect(log).toHaveBeenCalledWith('Unable to initialize the parameters', error))
})
