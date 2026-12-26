import * as path from 'node:path'
import * as sass from 'sass'

/**
 * Returns the declarations inside the `@media (forced-colors: active)` block for the
 * `:where(...):focus-visible` selector, so assertions target that block instead of
 * matching anywhere in the stylesheet.
 */
function forcedColorsDeclarations(css: string): string {
  const mediaStart = css.indexOf('@media (forced-colors: active)')
  expect(mediaStart).toBeGreaterThanOrEqual(0)
  const blockStart = css.indexOf('{', mediaStart)
  const blockEnd = css.indexOf('}', blockStart)
  expect(blockEnd).toBeGreaterThan(blockStart)
  return css.slice(blockStart + 1, blockEnd)
}

describe('focus-ring baseline', () => {
  const css = sass.compile(path.join(__dirname, '..', 'focus-ring.scss')).css

  it('uses lowest-specificity :where() selector on :focus-visible', () => {
    expect(css).toMatch(/:where\([^{]*\):focus-visible/)
  })

  it('defines a 2px outline from theme tokens without hardcoded colours', () => {
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(css).toContain(
      'var(--p-focus-ring-width, 2px) solid var(--p-onecx-focus-ring-color, var(--primary-color, var(--primary-color-default)))'
    )
    expect(css).toContain('outline-offset: var(--p-focus-ring-offset, 2px)')
    expect(css).toContain(
      'var(--p-onecx-focus-ring-inverse-color, var(--content-bg-color, var(--content-bg-color-default)))'
    )
  })

  it('keeps a visible Highlight outline and removes the halo in forced-colors mode', () => {
    const forcedColors = forcedColorsDeclarations(css)
    expect(forcedColors).toContain('outline-color: Highlight')
    expect(forcedColors).toContain('box-shadow: none')
  })
})
