import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ActivatedRoute, Router } from '@angular/router'
import { TranslateModule, TranslateService } from '@ngx-translate/core'

import { GlobalErrorComponent } from './global-error.component'

function render(lang: 'en' | 'de') {
  TestBed.configureTestingModule({
    imports: [GlobalErrorComponent, TranslateModule.forRoot()],
    providers: [
      { provide: Router, useValue: { navigateByUrl: jest.fn() } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => 'E42' } } } }
    ]
  })
  const translate = TestBed.inject(TranslateService)
  translate.setTranslation('en', {
    GLOBAL_ERROR: {
      TITLE: 'Something went wrong',
      DESCRIPTION: 'desc',
      ERROR_CODE: 'Error code:',
      ACTION: 'Try again'
    }
  })
  translate.setTranslation('de', {
    GLOBAL_ERROR: {
      TITLE: 'Etwas ist schiefgelaufen',
      DESCRIPTION: 'desc',
      ERROR_CODE: 'Fehlercode:',
      ACTION: 'Erneut versuchen'
    }
  })
  translate.use(lang)
  const fixture = TestBed.createComponent(GlobalErrorComponent)
  document.body.appendChild(fixture.nativeElement)
  fixture.detectChanges()
  return fixture
}

describe('GlobalErrorComponent', () => {
  it('uses route values, navigates back, and reloads the page', () => {
    const navigateByUrl = jest.fn()
    const jsdomError = jest.spyOn(console, 'error').mockImplementation()
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        { provide: Router, useValue: { navigateByUrl } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: (key: string) => (key === 'err' ? 'E1000' : '/home') } } }
        }
      ]
    })
    const component = TestBed.runInInjectionContext(() => new GlobalErrorComponent())

    component.onGoBack()
    expect(() => component.reload()).not.toThrow()

    expect(component.errCode).toBe('E1000')
    expect(component.backUrl).toBe('/home')
    expect(navigateByUrl).toHaveBeenCalledWith('/home')
    expect(jsdomError).toHaveBeenCalled()
    jsdomError.mockRestore()
  })

  it('uses the fallback route values when query parameters are missing', () => {
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        { provide: Router, useValue: { navigateByUrl: jest.fn() } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => null } } } }
      ]
    })

    const component = TestBed.runInInjectionContext(() => new GlobalErrorComponent())
    expect(component.errCode).toBe('E1001_FAILED_START')
    expect(component.backUrl).toBe('/')
  })

  describe('rendering', () => {
    let currentFixture: ComponentFixture<GlobalErrorComponent> | undefined

    // the tests below append their host to document.body, so remove it here: an assertion that fails
    // before the end of the test body would otherwise leak the host into the following tests
    afterEach(() => {
      currentFixture?.nativeElement.remove()
      currentFixture = undefined
    })

    function render(lang: 'en' | 'de') {
      TestBed.configureTestingModule({
        imports: [GlobalErrorComponent, TranslateModule.forRoot()],
        providers: [
          { provide: Router, useValue: { navigateByUrl: jest.fn() } },
          { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => 'E42' } } } }
        ]
      })
      const translate = TestBed.inject(TranslateService)
      translate.setTranslation('en', {
        GLOBAL_ERROR: {
          TITLE: 'Something went wrong',
          DESCRIPTION: 'desc',
          ERROR_CODE: 'Error code:',
          ACTION: 'Try again'
        }
      })
      translate.setTranslation('de', {
        GLOBAL_ERROR: {
          TITLE: 'Etwas ist schiefgelaufen',
          DESCRIPTION: 'desc',
          ERROR_CODE: 'Fehlercode:',
          ACTION: 'Erneut versuchen'
        }
      })
      translate.use(lang)
      const fixture = TestBed.createComponent(GlobalErrorComponent)
      currentFixture = fixture
      document.body.appendChild(fixture.nativeElement)
      fixture.detectChanges()
      return fixture
    }

    it('given a GLOBAL_ERROR key cannot be resolved, when the view renders, then each text shows its English default', () => {
      TestBed.configureTestingModule({
        imports: [GlobalErrorComponent, TranslateModule.forRoot()],
        providers: [
          { provide: Router, useValue: { navigateByUrl: jest.fn() } },
          { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => 'E42' } } } }
        ]
      })
      const fixture = TestBed.createComponent(GlobalErrorComponent)
      document.body.appendChild(fixture.nativeElement)
      fixture.detectChanges()
      const el: HTMLElement = fixture.nativeElement
      expect(el.querySelector('h1')?.textContent?.trim()).toBe('Something went wrong')
      expect(el.querySelector('.pages-description')?.textContent?.trim()).toBe(
        'The application could not be started. Please try again. If the problem persists, contact your administrator.'
      )
      expect(el.querySelector('.pages-detail span')?.textContent?.trim()).toBe('Error code:')
      expect(el.querySelector('button')?.textContent?.trim()).toBe('Try again')
      expect(el.textContent).not.toContain('GLOBAL_ERROR')
    })

    it('renders no own main landmark, a level 1 heading and a named button', () => {
      const fixture = render('en')
      const el: HTMLElement = fixture.nativeElement
      // the shell frame (portal viewport) provides the single main landmark
      expect(el.querySelector('main')).toBeNull()
      expect(el.querySelectorAll('h1')).toHaveLength(1)
      expect(el.querySelector('h1')?.textContent?.trim()).toBe('Something went wrong')
      expect(el.querySelector('button')?.textContent?.trim()).toBe('Try again')
      expect(el.textContent).toContain('E42')
    })

    it('translates the button name to German', () => {
      const fixture = render('de')
      expect(fixture.nativeElement.querySelector('button').textContent.trim()).toBe('Erneut versuchen')
    })

    it('moves focus to the heading and requests no image', () => {
      const fixture = render('en')
      const h1 = fixture.nativeElement.querySelector('h1')
      expect(document.activeElement).toBe(h1)
      expect(h1.getAttribute('tabindex')).toBe('-1')
      expect(fixture.nativeElement.querySelector('img')).toBeNull()
    })
  })
})
