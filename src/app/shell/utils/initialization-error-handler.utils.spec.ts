import { HttpErrorResponse } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'

import { initializationErrorHandler } from './initialization-error-handler.utils'

describe('initializationErrorHandler', () => {
  let router: Router

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: Router, useValue: { navigate: vi.fn() } }]
    })

    router = TestBed.inject(Router)
    //vi.spyOn(console, 'error').mockImplementation(vi.fn()) // disable console output
  })

  it('should log the error and navigate to the error page with fragment parameters for ErrorEvent', () => {
    const errorEvent = new ErrorEvent('Network error', { error: { message: 'A Network error has occurred' } })
    const consoleSpy = vi.spyOn(console, 'error')

    initializationErrorHandler(errorEvent, router)

    expect(consoleSpy).toHaveBeenCalledWith(errorEvent)
    expect(router.navigate).toHaveBeenCalledWith(['portal-initialization-error-page'], {
      fragment: expect.stringContaining('Network+error')
    })

    consoleSpy.mockRestore()
  })

  it('should log the error and navigate to the error page with fragment parameters for HttpErrorResponse', () => {
    const httpErrorResponse = new HttpErrorResponse({
      error: {
        detail: 'Detail message',
        errorCode: '404',
        invalidParams: [{ name: 'param1', message: 'Invalid' }],
        params: [{ key: 'key1', value: 'value1' }]
      },
      status: 404,
      statusText: 'Not Found',
      url: 'http://example.com'
    })
    ;(httpErrorResponse as any)['message'] = 'HTTP error occurred'
    const consoleSpy = vi.spyOn(console, 'error')

    initializationErrorHandler(httpErrorResponse, router)

    expect(consoleSpy).toHaveBeenCalledWith(httpErrorResponse)
    expect(router.navigate).toHaveBeenCalledWith(['portal-initialization-error-page'], {
      fragment: expect.stringContaining('message=HTTP+error+occurred')
    })
    expect(router.navigate).toHaveBeenCalledWith(['portal-initialization-error-page'], {
      fragment: expect.stringContaining('detail=Detail+message')
    })
    expect(router.navigate).toHaveBeenCalledWith(['portal-initialization-error-page'], {
      fragment: expect.stringContaining('errorCode=404')
    })
    expect(router.navigate).toHaveBeenCalledWith(['portal-initialization-error-page'], {
      fragment: expect.stringContaining('invalidParams=%5Bparam1%3A+Invalid%5D')
    })
    expect(router.navigate).toHaveBeenCalledWith(['portal-initialization-error-page'], {
      fragment: expect.stringContaining('params=%5Bkey1%3A+value1%5D')
    })

    consoleSpy.mockRestore()
  })

  it('should handle unknown error types gracefully', () => {
    const unknownError = { anything: 'Unknown error' }
    const consoleSpy = vi.spyOn(console, 'error')

    initializationErrorHandler(unknownError, router)

    expect(consoleSpy).toHaveBeenCalledWith(unknownError)
    expect(router.navigate).toHaveBeenCalledWith(['portal-initialization-error-page'], {
      fragment: expect.stringContaining('message=')
    })

    consoleSpy.mockRestore()
  })

  it('does not navigate when the error-page route is already active', () => {
    const originalUrl = window.location.href
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    window.history.replaceState(null, '', '/portal-initialization-error-page')

    initializationErrorHandler(new Error('already redirected'), router)

    expect(router.navigate).not.toHaveBeenCalled()

    window.history.replaceState(null, '', originalUrl)
    consoleSpy.mockRestore()
  })
})
