import { LIVE_ANNOUNCER_ELEMENT_TOKEN } from '@angular/cdk/a11y'
import { HttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { NgZone } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { firstValueFrom } from 'rxjs'

import { provideShellFoundation } from './foundation.providers'

beforeEach(() => {
  TestBed.configureTestingModule({ providers: [provideShellFoundation(), provideHttpClientTesting()] })
})

it('given the shell, when started, then change detection coalesces events', () => {
  expect(TestBed.inject(NgZone)).toHaveProperty('shouldCoalesceEventChangeDetection', true)
})

it('given the shell, when the live announcer element is requested, then a polite live region is attached', () => {
  const element = TestBed.inject(LIVE_ANNOUNCER_ELEMENT_TOKEN) as HTMLElement

  expect(document.body.contains(element)).toBe(true)
  expect(element.getAttribute('aria-live')).toBe('polite')
})

it('given a stylesheet with relative assets, when loaded, then the asset urls are resolved', async () => {
  const css = firstValueFrom(TestBed.inject(HttpClient).get('/mfe/styles.css', { responseType: 'text' }))

  TestBed.inject(HttpTestingController)
    .expectOne('/mfe/styles.css')
    .flush('a { background: url(logo.png) }', { headers: { 'Content-Type': 'text/css' } })

  expect(await css).toContain('/mfe/logo.png')
})
