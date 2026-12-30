import { TestBed } from '@angular/core/testing'
import { Title } from '@angular/platform-browser'
import { provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { TranslateService } from '@ngx-translate/core'

import { provideTranslateTestingService } from '@onecx/angular-testing'

import { ErrorModule } from './error.module'

describe('ErrorModule', () => {
  it('given the error module, when its route is opened, then the error page is shown with its title', async () => {
    TestBed.configureTestingModule({
      imports: [ErrorModule],
      providers: [
        provideRouter([]),
        provideTranslateTestingService({ en: { ERROR_PAGE: { TITLE: 'Something went wrong' } } })
      ]
    })
    TestBed.inject(TranslateService).use('en')

    const harness = await RouterTestingHarness.create('/')

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('Something went wrong')
    expect(TestBed.inject(Title).getTitle()).toBe('PAGE_TITLES.ERROR')
  })
})
