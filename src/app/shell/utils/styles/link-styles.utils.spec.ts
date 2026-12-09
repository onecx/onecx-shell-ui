import { readFileSync } from 'node:fs'

import { compileString } from 'sass'

// Stylesheet root: jest runs with the workspace root as cwd (see jest.config.ts / jest.preset.js).
const STYLESHEET = 'src/global-styles.scss'
// Links that are navigation-like rather than inline links in running text must keep the plain look.
const PLAIN_CONTEXT_SELECTORS = [
  'footer a',
  '.onecx-body-footer a',
  '.onecx-skip-link',
  '.p-paginator a',
  '[role=tab] a',
  '[role=option] a',
  '[role=menuitem] a',
  '[role=treeitem] a',
  '.p-breadcrumb a',
  '.p-dock a',
  '.ocx-link-plain'
]

let compiledCss = ''

beforeAll(() => {
  // Mirrors the build's sass load paths: relative imports resolve next to the stylesheet,
  // `node_modules/...` imports resolve from the workspace root.
  const result = compileString(readFileSync(STYLESHEET, 'utf8'), {
    url: new URL(`file://${process.cwd()}/${STYLESHEET}`),
    loadPaths: [process.cwd()],
    logger: { warn: () => undefined }
  })
  compiledCss = result.css
})

function plainLinkRule(): string {
  // The plain rule is the `a:where(...)` block that resets text-decoration; the :where() list
  // carries the opt-out contexts.
  const match = compiledCss.match(/a:where\([^)]*\)\s*{[^}]*}/)
  expect(match).not.toBeNull()
  return match![0]
}

describe('shared link styles', () => {
  it('given the compiled stylesheet, when a link is inline running text, then it is underlined with the regular text colour', () => {
    const match = compiledCss.match(/body a:not\(:where\([^)]*\)\)\s*{[^}]*}/)
    expect(match).not.toBeNull()
    expect(match![0]).toContain('text-decoration: underline')
    expect(match![0]).toContain('var(--text-color')
  })

  it.each(PLAIN_CONTEXT_SELECTORS)(
    'given the compiled stylesheet, when a link is in the plain context "%s", then it opts out of the underline',
    (selector) => {
      expect(plainLinkRule()).toContain(selector)
    }
  )

  it('given the compiled stylesheet, when a link keeps the plain look, then it has no underline and the secondary text colour', () => {
    const rule = plainLinkRule()
    expect(rule).toContain('text-decoration: none')
    expect(rule).toContain('var(--text-secondary-color')
  })
})
