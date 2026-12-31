import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import { ErrorPageComponent } from './error-page.component'

const errorPage = (path: string) => `/remote-loading-error-page;requestedApplicationPath=${encodeURIComponent(path)}`

/** Shows the error page for a failure of `#a`, then navigates to it again for a failure of `#b`. */
async function failTwice() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'remote-loading-error-page', component: ErrorPageComponent }]),
      provideTranslateTestingService({ en: {} })
    ]
  })
  const harness = await RouterTestingHarness.create(errorPage('#a'))
  await harness.navigateByUrl(errorPage('#b'))
  harness.detectChanges()
  return harness.routeNativeElement as HTMLElement
}

describe('ErrorPageComponent on repeated failures', () => {
  afterEach(() => window.history.replaceState({}, '', '/'))

  it('given a shown failure, when another one is reported, then the page names the latest path', async () => {
    const page = await failTwice()

    expect(page.querySelector('i')?.textContent).toBe('#b')
  })

  it('given a second failure, when reload is pressed, then the browser opens the latest path', async () => {
    const page = await failTwice()

    page.querySelector('button')?.click()

    expect(window.location.href).toBe(`${window.location.origin}/#b`)
  })
})
