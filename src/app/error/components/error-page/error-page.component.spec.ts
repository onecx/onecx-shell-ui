import { TestBed } from '@angular/core/testing'
import { ActivatedRoute, convertToParamMap } from '@angular/router'
import { of } from 'rxjs'

import { ErrorPageComponent } from './error-page.component'

function createComponent(requestedApplicationPath: string | null) {
  const paramMap = of(convertToParamMap(requestedApplicationPath === null ? {} : { requestedApplicationPath }))
  TestBed.configureTestingModule({ providers: [{ provide: ActivatedRoute, useValue: { paramMap } }] })
  return TestBed.runInInjectionContext(() => new ErrorPageComponent())
}

describe('ErrorPageComponent', () => {
  afterEach(() => {
    window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`)
  })

  it('given a requested path in the route, when the page is created, then the path is exposed', () => {
    expect(createComponent('#reload').requestedApplicationPath()).toBe('#reload')
  })

  it('given no requested path in the route, when the page is created, then the path is empty', () => {
    expect(createComponent(null).requestedApplicationPath()).toBe('')
  })

  it('given a requested path, when the page is reloaded, then the browser navigates to it under the deployment path', () => {
    const component = createComponent('#reload')

    component.onReloadPage()

    expect(window.location.href).toBe(`${window.location.origin}/#reload`)
  })
})
