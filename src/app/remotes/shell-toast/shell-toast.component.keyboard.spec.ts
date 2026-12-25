import { ErrorHandler } from '@angular/core'
import { TestBed } from '@angular/core/testing'

import {
  advance,
  createShellToast,
  focusIn,
  focusOut,
  pressEscape,
  showToast,
  toastElements,
  useShellToastTestBed
} from './shell-toast.component.harness'

/** A shell toast placed inside a toast that does not belong to it, with its own close button. */
function createShellToastInForeignToast() {
  const { fixture } = createShellToast()
  const foreignToast = document.createElement('div')
  foreignToast.className = 'p-toast-message'
  const closeButton = document.createElement('button')
  closeButton.className = 'p-toast-close-button'
  foreignToast.append(closeButton, fixture.nativeElement)
  document.body.append(foreignToast)
  const onClose = jest.fn()
  closeButton.addEventListener('click', onClose)
  return { host: fixture.nativeElement as HTMLElement, foreignToast, onClose }
}

describe('OneCXShellToastComponent keyboard handling', () => {
  useShellToastTestBed()

  it('given focus in a toast, when Escape is pressed, then the toast is closed', async () => {
    const { fixture, button } = await showToast('error')

    const event = pressEscape(button)
    await advance(fixture, 1000)

    expect(event.defaultPrevented).toBe(true)
    expect(toastElements(fixture)).toHaveLength(0)
  })

  it('given focus outside any toast, when Escape is pressed, then nothing happens', async () => {
    const { fixture } = await showToast('error')

    const event = pressEscape(fixture.nativeElement)
    await advance(fixture, 1000)

    expect(event.defaultPrevented).toBe(false)
    expect(toastElements(fixture)).toHaveLength(1)
  })

  it('given a toast without close button, when Escape is pressed in it, then it stays open', async () => {
    const { fixture, messageService } = createShellToast()
    messageService.add({ severity: 'error', summary: 'ERR', sticky: true, closable: false })
    await advance(fixture, 1)

    const event = pressEscape(toastElements(fixture)[0])
    await advance(fixture, 1000)

    expect(event.defaultPrevented).toBe(false)
    expect(toastElements(fixture)).toHaveLength(1)
  })

  it('given an event target that is not an element, when Escape is pressed, then no error is raised', () => {
    const { fixture } = createShellToast()
    const handleError = jest.spyOn(TestBed.inject(ErrorHandler), 'handleError')
    const text = document.createTextNode('text')
    fixture.nativeElement.append(text)

    const event = pressEscape(text)

    expect(event.defaultPrevented).toBe(false)
    expect(handleError).not.toHaveBeenCalled()
  })

  describe('with a toast outside of the component', () => {
    afterEach(() => document.body.replaceChildren())

    it('given a surrounding foreign toast, when Escape is pressed, then it is not closed', () => {
      const { host, onClose } = createShellToastInForeignToast()

      const event = pressEscape(host)

      expect(event.defaultPrevented).toBe(false)
      expect(onClose).not.toHaveBeenCalled()
    })

    it('given a surrounding foreign toast, when the component gets focus, then its timer is not paused', () => {
      const { host, foreignToast } = createShellToastInForeignToast()
      const onPause = jest.fn()
      foreignToast.addEventListener('mouseenter', onPause)

      focusIn(host)

      expect(onPause).not.toHaveBeenCalled()
    })

    it('given a surrounding foreign toast, when the component loses focus, then its timer is not restarted', () => {
      const { host, foreignToast } = createShellToastInForeignToast()
      const onResume = jest.fn()
      foreignToast.addEventListener('mouseleave', onResume)

      focusOut(host)

      expect(onResume).not.toHaveBeenCalled()
    })
  })
})
