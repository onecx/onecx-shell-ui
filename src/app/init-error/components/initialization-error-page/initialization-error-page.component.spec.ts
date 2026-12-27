import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ActivatedRoute } from '@angular/router'
import { firstValueFrom, of } from 'rxjs'

import { provideTranslateTestingService } from '@onecx/angular-testing'

import { InitializationErrorPageComponent } from './initialization-error-page.component'

const fragmentParams = {
  message: 'Test Error',
  requestedUrl: 'http://example.com',
  detail: 'Detail message',
  errorCode: '404',
  invalidParams: '[param1: Invalid]',
  params: '[key1: value1]'
}

async function renderPage(fragment: string | null): Promise<ComponentFixture<InitializationErrorPageComponent>> {
  await TestBed.configureTestingModule({
    imports: [InitializationErrorPageComponent],
    providers: [{ provide: ActivatedRoute, useValue: { fragment: of(fragment) } }, provideTranslateTestingService({})]
  }).compileComponents()

  const fixture = TestBed.createComponent(InitializationErrorPageComponent)
  fixture.detectChanges()
  return fixture
}

const toFragment = (params: Record<string, string>) => new URLSearchParams(params).toString()

const textOf = (fixture: ComponentFixture<unknown>, selector: string): string | undefined =>
  (fixture.nativeElement as HTMLElement).querySelector(selector)?.textContent?.trim()

const logoutButton = (fixture: ComponentFixture<unknown>) =>
  (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
    'section.onecx-init-error button.onecx-init-error-logout'
  )

describe('InitializationErrorPageComponent', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('given error details in the URL fragment, when rendered, then displays each of them', async () => {
    const fixture = await renderPage(toFragment(fragmentParams))

    expect(textOf(fixture, '#onecxInitializationErrorMessage .onecx-init-error-value')).toBe('Test Error')
    expect(textOf(fixture, '#onecxInitializationErrorRequestedUrl .onecx-init-error-value')).toBe('http://example.com')
    expect(textOf(fixture, '#onecxInitializationErrorDetail .onecx-init-error-value')).toBe('Detail message')
    expect(textOf(fixture, '#onecxInitializationErrorErrorCode .onecx-init-error-value')).toBe('404')
    expect(textOf(fixture, '#onecxInitializationErrorInvalidParams .onecx-init-error-value')).toBe('[param1: Invalid]')
    expect(textOf(fixture, '#onecxInitializationErrorParams .onecx-init-error-value')).toBe('[key1: value1]')
  })

  it('given no URL fragment, when rendered, then displays no error details', async () => {
    const fixture = await renderPage(null)

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.onecx-init-error-value')).toHaveLength(0)
  })

  it('given no URL fragment, when the error is read, then missing values have their defaults', async () => {
    const fixture = await renderPage(null)

    await expect(firstValueFrom(fixture.componentInstance.error$)).resolves.toEqual({
      message: '',
      requestedUrl: '',
      detail: null,
      errorCode: null,
      params: null,
      invalidParams: null
    })
  })

  it('given a 300-character requested URL, when rendered, then shows it completely in the value element', async () => {
    const longUrl = 'https://example.com/' + 'a'.repeat(280)

    const fixture = await renderPage(toFragment({ requestedUrl: longUrl }))

    expect(textOf(fixture, '#onecxInitializationErrorRequestedUrl .onecx-init-error-value')).toBe(longUrl)
  })

  it('given the error page, when rendered, then offers a labelled logout button in the error section', async () => {
    const fixture = await renderPage(null)

    expect(logoutButton(fixture)?.textContent?.trim()).toBe('LOGOUT')
  })

  it('given the error page, when the logout button is clicked, then publishes a logout event', async () => {
    const fixture = await renderPage(null)
    const publish = jest
      .spyOn(fixture.componentInstance.eventsTopic, 'publish')
      .mockImplementation(() => Promise.resolve())

    logoutButton(fixture)?.click()

    expect(publish).toHaveBeenCalledWith({ type: 'authentication#logoutButtonClicked' })
  })

  it('given the error page, when destroyed, then releases the events topic', async () => {
    const fixture = await renderPage(null)
    const destroy = jest.spyOn(fixture.componentInstance.eventsTopic, 'destroy')

    fixture.destroy()

    expect(destroy).toHaveBeenCalled()
  })
})
