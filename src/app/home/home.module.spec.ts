import { TestBed } from '@angular/core/testing'
import { Title } from '@angular/platform-browser'
import { provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { TranslateService } from '@ngx-translate/core'
import { of } from 'rxjs'

import { AppStateService, UserService } from '@onecx/angular-integration-interface'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import { HomeModule } from './home.module'

describe('HomeModule', () => {
  it('given the home module, when its route is opened, then the home page is shown with its title', async () => {
    TestBed.configureTestingModule({
      imports: [HomeModule],
      providers: [
        provideRouter([]),
        { provide: UserService, useValue: { profile$: of({ person: { firstName: 'Ada' } }) } },
        { provide: AppStateService, useValue: { currentWorkspace$: of({ displayName: 'Admin' }) } },
        provideTranslateTestingService({ en: { WELCOME: { TITLE: 'Hello' } } })
      ]
    })
    TestBed.inject(TranslateService).use('en')

    const harness = await RouterTestingHarness.create('/')

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('Hello Ada')
    expect(TestBed.inject(Title).getTitle()).toBe('PAGE_TITLES.HOME')
  })
})
