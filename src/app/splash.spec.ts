import { readFileSync } from 'node:fs'
import { join } from 'node:path'

describe('index.html splash screen', () => {
  let splash: HTMLElement

  beforeAll(() => {
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf-8')
    const doc = new DOMParser().parseFromString(html, 'text/html')
    splash = doc.querySelector<HTMLElement>('.splash') as HTMLElement
  })

  it('exists', () => {
    expect(splash).not.toBeNull()
  })

  it('shows a visible "Welcome" heading for sighted users, kept hidden from assistive technology', () => {
    const title = splash.querySelector('h1.splash-title')

    expect(title?.textContent?.trim()).toBe('Welcome')
    // Decorative: the whole splash is AT-hidden, so this h1 is never announced
    // and the shell pages keep their single, translated h1.
    expect(splash.getAttribute('aria-hidden')).toBe('true')
  })

  it('hides the decorative splash graphic from assistive technology', () => {
    const svg = splash.querySelector('svg')

    expect(splash.getAttribute('aria-hidden')).toBe('true')
    expect(svg?.getAttribute('aria-hidden')).toBe('true')
    expect(svg?.getAttribute('focusable')).toBe('false')
    expect(splash.querySelector('[tabindex], a, button, input')).toBeNull()
  })
})
