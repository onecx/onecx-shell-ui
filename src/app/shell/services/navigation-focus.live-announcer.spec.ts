import { createShellLiveAnnouncerElement } from './navigation-focus.service'

describe('createShellLiveAnnouncerElement', () => {
  const clobberLikeAnMfe = () => {
    document.querySelectorAll('.cdk-live-announcer-element').forEach((el) => el.remove())
  }

  beforeEach(() => {
    document.getElementById('onecx-shell-live-announcer')?.remove()
  })

  it('given a document body, when created, then the element is a connected polite live region', () => {
    const el = createShellLiveAnnouncerElement(document)

    expect(el.isConnected).toBe(true)
    expect(el.getAttribute('aria-live')).toBe('polite')
    expect(el.getAttribute('aria-atomic')).toBe('true')
    expect(el.classList.contains('cdk-live-announcer-element')).toBe(false)
  })

  it('given the element, when an MFE removes CDK announcer elements, then it survives', () => {
    const el = createShellLiveAnnouncerElement(document)

    clobberLikeAnMfe()

    expect(el.isConnected).toBe(true)
  })

  it('given a document without body, when created, then a configured but unattached element is returned', () => {
    const doc = document.implementation.createHTMLDocument('no-body')
    // no <body> yet, e.g. before it is parsed
    doc.body.remove()
    expect(doc.body).toBeNull()

    const el = createShellLiveAnnouncerElement(doc)

    expect(el.isConnected).toBe(false)
    expect(el.id).toBe('onecx-shell-live-announcer')
    expect(el.getAttribute('aria-live')).toBe('polite')
    expect(el.getAttribute('aria-atomic')).toBe('true')
    expect(el.classList.contains('cdk-visually-hidden')).toBe(true)
  })
})
