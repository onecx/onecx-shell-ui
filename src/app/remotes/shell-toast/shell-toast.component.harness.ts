import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { ReplaySubject } from 'rxjs'

import { PortalMessageServiceMock, providePortalMessageServiceMock } from '@onecx/angular-integration-interface/mocks'
import { provideTranslateTestingService } from '@onecx/angular-testing'
import { REMOTE_COMPONENT_CONFIG } from '@onecx/angular-utils'
import { MessageService } from '@openng/optimus-ui/api'
import { ToastModule } from '@openng/optimus-ui/toast'

import { OneCXShellToastComponent } from './shell-toast.component'

const fixtures: ComponentFixture<OneCXShellToastComponent>[] = []

async function configureTestBed() {
  await TestBed.configureTestingModule({
    imports: [NoopAnimationsModule],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideTranslateTestingService({})]
  })
    .overrideComponent(OneCXShellToastComponent, {
      set: {
        imports: [ToastModule],
        providers: [
          providePortalMessageServiceMock(),
          { provide: REMOTE_COMPONENT_CONFIG, useValue: new ReplaySubject<string>(1) },
          MessageService
        ]
      }
    })
    .compileComponents()
}

function destroyFixtures() {
  for (const fixture of fixtures.splice(0)) {
    fixture.componentRef.injector.get(MessageService).clear()
    fixture.destroy()
  }
}

/** Registers the TestBed setup of the toast specs; all their timers are fake. */
export function useShellToastTestBed() {
  beforeEach(async () => {
    jest.useFakeTimers()
    await configureTestBed()
  })

  afterEach(() => {
    destroyFixtures()
    jest.clearAllTimers()
    jest.useRealTimers()
  })
}

export function createShellToast() {
  const fixture = TestBed.createComponent(OneCXShellToastComponent)
  fixtures.push(fixture)
  // the component provides its own instances, so they come from its injector
  const messageService = fixture.componentRef.injector.get(MessageService)
  const portalMessages = fixture.componentRef.injector.get(PortalMessageServiceMock)
  fixture.detectChanges()
  return { fixture, messageService, portalMessages }
}

export async function advance(fixture: ComponentFixture<OneCXShellToastComponent>, ms: number) {
  jest.advanceTimersByTime(ms)
  await Promise.resolve()
  fixture.detectChanges()
}

export function toastElements(fixture: { nativeElement: HTMLElement }) {
  return Array.from(fixture.nativeElement.querySelectorAll<HTMLElement>('.p-toast-message'))
}

export async function showToast(severity: 'info' | 'error') {
  const toast = createShellToast()
  toast.portalMessages[severity]({ summaryKey: 'KEY' })
  await advance(toast.fixture, 1)
  const item = toastElements(toast.fixture)[0]
  const button = item?.querySelector<HTMLElement>('button')
  if (!button) throw new Error('toast with close button not found')
  return { ...toast, item, button }
}

/** Lets a full info toast life and the removal of the toast pass. */
export async function expireInfoToast(fixture: ComponentFixture<OneCXShellToastComponent>) {
  await advance(fixture, 10001)
  await advance(fixture, 1000)
}

export function focusIn(element: Element, relatedTarget?: Element) {
  element.dispatchEvent(new FocusEvent('focusin', { bubbles: true, relatedTarget }))
}

export function focusOut(element: Element, relatedTarget?: Element) {
  element.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget }))
}

export function pointer(element: Element, type: 'mouseenter' | 'mouseleave') {
  element.dispatchEvent(new MouseEvent(type))
}

export function pressEscape(element: Node) {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  element.dispatchEvent(event)
  return event
}
