import {
  advance,
  expireInfoToast,
  focusIn,
  focusOut,
  pointer,
  showToast,
  toastElements,
  useShellToastTestBed
} from './shell-toast.component.harness'

/** An info toast that got the focus 5 s after it was shown. */
async function focusedInfoToast() {
  const toast = await showToast('info')
  await advance(toast.fixture, 5000)
  focusIn(toast.button)
  return toast
}

describe('OneCXShellToastComponent pausing on focus and hover', () => {
  useShellToastTestBed()

  it('given an info toast with focus inside, when 60 s pass, then it is still open', async () => {
    const { fixture } = await focusedInfoToast()

    await advance(fixture, 60000)

    expect(toastElements(fixture)).toHaveLength(1)
  })

  it('given a paused toast, when the focus leaves it, then it stays open for another 9 s', async () => {
    const { fixture, button } = await focusedInfoToast()
    await advance(fixture, 60000)

    focusOut(button)
    await advance(fixture, 9000)

    expect(toastElements(fixture)).toHaveLength(1)
  })

  it('given a paused toast, when the focus leaves it, then it closes after its life', async () => {
    const { fixture, button } = await focusedInfoToast()
    await advance(fixture, 60000)

    focusOut(button)
    await expireInfoToast(fixture)

    expect(toastElements(fixture)).toHaveLength(0)
  })

  it('given a focused toast, when the focus moves within it, then it stays paused', async () => {
    const { fixture, item, button } = await focusedInfoToast()
    // focus is forwarded to the toast as pointer events: a move within the toast must not forward any
    const onForwarded = jest.fn()
    item.addEventListener('mouseenter', onForwarded)
    item.addEventListener('mouseleave', onForwarded)

    focusOut(button, item)
    focusIn(item, button)
    await advance(fixture, 60000)

    expect(onForwarded).not.toHaveBeenCalled()
    expect(toastElements(fixture)).toHaveLength(1)
  })

  it('given a hovered info toast, when 60 s pass, then it is still open', async () => {
    const { fixture, item } = await showToast('info')

    pointer(item, 'mouseenter')
    await advance(fixture, 60000)

    expect(toastElements(fixture)).toHaveLength(1)
  })

  it('given a hovered info toast, when the pointer leaves it, then it closes after its life', async () => {
    const { fixture, item } = await showToast('info')
    pointer(item, 'mouseenter')
    await advance(fixture, 60000)

    pointer(item, 'mouseleave')
    await expireInfoToast(fixture)

    expect(toastElements(fixture)).toHaveLength(0)
  })

  it('given a focused toast, when the pointer enters and leaves it, then it stays paused', async () => {
    const { fixture, item } = await focusedInfoToast()

    pointer(item, 'mouseenter')
    pointer(item, 'mouseleave')
    await advance(fixture, 60000)

    expect(toastElements(fixture)).toHaveLength(1)
  })

  it('given a focused and once hovered toast, when the focus leaves it, then it closes after its life', async () => {
    const { fixture, item, button } = await focusedInfoToast()
    pointer(item, 'mouseenter')
    pointer(item, 'mouseleave')

    focusOut(button)
    await expireInfoToast(fixture)

    expect(toastElements(fixture)).toHaveLength(0)
  })

  it('given a hovered toast, when the focus enters and leaves it, then it stays paused', async () => {
    const { fixture, item, button } = await showToast('info')
    pointer(item, 'mouseenter')

    focusIn(button)
    focusOut(button)
    await advance(fixture, 60000)

    expect(toastElements(fixture)).toHaveLength(1)
  })

  it('given a hovered toast the focus has left, when the pointer leaves it, then it closes after its life', async () => {
    const { fixture, item, button } = await showToast('info')
    pointer(item, 'mouseenter')
    focusIn(button)
    focusOut(button)

    pointer(item, 'mouseleave')
    await expireInfoToast(fixture)

    expect(toastElements(fixture)).toHaveLength(0)
  })

  it('given a hovered toast, when the pointer leaves an element inside it, then it stays paused', async () => {
    const { fixture, item, button } = await showToast('info')
    pointer(item, 'mouseenter')

    pointer(button, 'mouseleave')
    focusIn(button)
    focusOut(button)
    await advance(fixture, 60000)

    expect(toastElements(fixture)).toHaveLength(1)
  })
})
