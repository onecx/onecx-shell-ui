import { TestBed } from '@angular/core/testing'
import { Title } from '@angular/platform-browser'
import { provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { TranslateService } from '@ngx-translate/core'

import { provideTranslateTestingService } from '@onecx/angular-testing'

import { InitErrorModule } from './init-error.module'

describe('InitErrorModule', () => {
  it('given the initialization error module, when its route is opened, then the initialization error page is shown with its title', async () => {
    TestBed.configureTestingModule({
      imports: [InitErrorModule],
      providers: [
        provideRouter([]),
        provideTranslateTestingService({ en: { INITIALIZATION_ERROR_PAGE: { TITLE: 'The shell cannot start' } } })
      ]
    })
    TestBed.inject(TranslateService).use('en')

    const harness = await RouterTestingHarness.create('/')

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('The shell cannot start')
    expect(TestBed.inject(Title).getTitle()).toBe('PAGE_TITLES.INITIALIZATION_ERROR')
  })
})
