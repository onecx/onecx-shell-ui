import { TestBed } from '@angular/core/testing'
import { Title } from '@angular/platform-browser'
import { provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { TranslateService } from '@ngx-translate/core'
import { Subject } from 'rxjs'

import { AppStateService } from '@onecx/angular-integration-interface'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import { NotFoundModule } from './not-found.module'

describe('NotFoundModule', () => {
  it('given the not found module, when its route is opened, then the not found page is shown with its title', async () => {
    TestBed.configureTestingModule({
      imports: [NotFoundModule],
      providers: [
        provideRouter([]),
        { provide: AppStateService, useValue: { currentMfe$: { publish: vi.fn() }, currentWorkspace$: new Subject() } },
        provideTranslateTestingService({ en: { NOT_FOUND_PAGE: { TITLE: 'Page not found' } } })
      ]
    })
    TestBed.inject(TranslateService).use('en')

    const harness = await RouterTestingHarness.create('/')

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('Page not found')
    expect(TestBed.inject(Title).getTitle()).toBe('PAGE_TITLES.NOT_FOUND')
  })
})
