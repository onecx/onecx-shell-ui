import { MARKED_AS_WRAPPED, MARKED_FOR_WRAPPING } from './shared-styles-host-overwrites.utils'
import { styleChangesListenerInitializer } from './style-changes-listener.utils'

/** Adds a component style like Angular's `SharedStylesHost` does and hands out the element which it keeps. */
async function addComponentStyle() {
  const style = document.createElement('style')
  style.textContent = '.dialog[_ngcontent-app] {}'
  style.dataset[MARKED_FOR_WRAPPING] = 'product|app'
  document.head.appendChild(style)
  await Promise.resolve()
  return style
}

const wrappedStyles = () => document.head.querySelectorAll('style[data-marked-as-wrapped]')

describe('cleanup of wrapped component styles', () => {
  beforeAll(styleChangesListenerInitializer)

  it('given a wrapped component style, when Angular removes its element, then no style remains', async () => {
    const style = await addComponentStyle()
    expect(style.dataset[MARKED_AS_WRAPPED]).toBe('')

    style.remove()

    expect(wrappedStyles()).toHaveLength(0)
  })

  it('given a component created several times, when each instance is destroyed, then the head does not grow', async () => {
    const first = await addComponentStyle()
    first.remove()
    const second = await addComponentStyle()
    second.remove()

    expect(wrappedStyles()).toHaveLength(0)
  })

  it('given a wrapped component style, when the listener has settled, then it is wrapped only once', async () => {
    const style = await addComponentStyle()
    await Promise.resolve()

    expect(style.textContent.match(/@supports/g)).toHaveLength(1)
    style.remove()
  })
})
