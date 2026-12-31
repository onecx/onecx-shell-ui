import { HttpErrorResponse } from '@angular/common/http'
import { Router } from '@angular/router'
import { Observable, of } from 'rxjs'

import { ProblemDetailResponse } from 'src/app/shared/generated'

type InitializationErrorDetails = ProblemDetailResponse

interface InitializationError {
  message: string
  details?: InitializationErrorDetails
}

function toInitializationError(error: any): InitializationError {
  if (error instanceof ErrorEvent) return { message: error.error?.message ?? error.message }
  if (error instanceof HttpErrorResponse) return { message: error.message, details: error.error }
  if (error instanceof Error) return { message: error.message }
  return { message: '' }
}

function formatList<T>(items: T[] | undefined, format: (item: T) => string) {
  return items ? `[${items.map(format).join(',')}]` : ''
}

function toErrorParams({ message, details }: InitializationError) {
  return new URLSearchParams({
    message,
    requestedUrl: window.location.href,
    detail: details?.detail ?? '',
    errorCode: details?.errorCode ?? '',
    invalidParams: formatList(details?.invalidParams, (p) => `${p.name}: ${p.message}`),
    params: formatList(details?.params, (p) => `${p.key}: ${p.value}`)
  }).toString()
}

export function initializationErrorHandler(error: any, router: Router): Observable<any> {
  console.error(error)
  const fragment = toErrorParams(toInitializationError(error))

  // only on first time: redirect and add message
  if (!fragment.includes('portal-initialization-error-page'))
    router.navigate(['portal-initialization-error-page'], { fragment })
  return of(undefined)
}
