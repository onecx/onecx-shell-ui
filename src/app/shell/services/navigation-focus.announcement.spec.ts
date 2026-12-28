import {
  flushRender,
  flushTitle,
  interact,
  setupNavigationFocus,
  startNavigationFocus,
  setTitle,
  teardownNavigationFocus
} from './navigation-focus.harness'
import { TITLE_MAX_WAIT_MS, TITLE_SETTLE_MS } from './navigation-focus.service'
import type { Mock } from 'vitest'

describe('NavigationFocusService title announcement', () => {
  let h: ReturnType<typeof startNavigationFocus<Mock>>

  beforeEach(() => {
    vi.useFakeTimers()
    h = setupNavigationFocus(vi.fn().mockResolvedValue(undefined))
    interact()
  })

  afterEach(() => {
    teardownNavigationFocus(h)
    vi.useRealTimers()
  })

  const visit = (url: string) => {
    h.menuLink.focus()
    h.navigateTo(url)
    flushRender()
    const focused = document.activeElement
    flushTitle()
    return focused
  }

  const keepChangingTitle = async (duration: number) => {
    for (let elapsed = 0; elapsed < duration; elapsed += TITLE_SETTLE_MS / 2) {
      await setTitle(`Title ${elapsed}`)
      vi.advanceTimersByTime(TITLE_SETTLE_MS / 2)
    }
  }

  it('given a path change, when the title has settled, then it is announced politely once', () => {
    h.navigateTo('/workspace/app-b')
    flushRender()
    expect(h.announce).not.toHaveBeenCalled()

    flushTitle()

    expect(h.announce).toHaveBeenCalledTimes(1)
    expect(h.announce).toHaveBeenCalledWith('Start - Workspace', 'polite')
  })

  it('given an unchanged title, when navigating repeatedly, then it is announced only once', () => {
    const focused = [visit('/workspace/app-a/search'), visit('/workspace/app-a/details/1'), visit('/workspace/app-b')]

    expect(focused).toEqual([h.main, h.main, h.main])
    expect(h.announce).toHaveBeenCalledTimes(1)
  })

  it('given an announced title, when navigating to a differently titled page, then the new title is announced', async () => {
    visit('/workspace/app-b')
    await setTitle('Other - Workspace')

    const focused = visit('/workspace/app-c')

    expect(focused).toBe(h.main)
    expect(h.announce).toHaveBeenCalledTimes(2)
    expect(h.announce).toHaveBeenLastCalledWith('Other - Workspace', 'polite')
  })

  it('given a title set asynchronously, when it is stable, then only the final title is announced', async () => {
    h.navigateTo('/workspace/app-b')
    vi.advanceTimersByTime(TITLE_SETTLE_MS - 100)
    await setTitle('Themes - Workspace')
    vi.advanceTimersByTime(TITLE_SETTLE_MS - 100)
    expect(h.announce).not.toHaveBeenCalled()

    vi.advanceTimersByTime(100)

    expect(h.announce).toHaveBeenCalledTimes(1)
    expect(h.announce).toHaveBeenCalledWith('Themes - Workspace', 'polite')
  })

  it('given head changes without a title change, when the title settles, then the wait is not extended', async () => {
    h.navigateTo('/workspace/app-b')
    vi.advanceTimersByTime(TITLE_SETTLE_MS - 100)
    document.head.appendChild(document.createElement('style'))
    await Promise.resolve()

    vi.advanceTimersByTime(100)

    expect(h.announce).toHaveBeenCalledTimes(1)
  })

  it('given a title that keeps changing, when the maximum wait is reached, then it is announced', async () => {
    h.navigateTo('/workspace/app-b')

    await keepChangingTitle(TITLE_MAX_WAIT_MS)

    expect(h.announce).toHaveBeenCalledTimes(1)
  })

  it('given a redirect chain, when it ends, then the title is announced only once', () => {
    h.navigateTo('/workspace/app-b')

    visit('/workspace/app-b/search')

    expect(h.announce).toHaveBeenCalledTimes(1)
  })

  it('given no main region, when the path changes, then the title is still announced', () => {
    document.body.innerHTML = '<p>no main</p>'

    visit('/workspace/app-b')

    expect(document.activeElement).toBe(document.body)
    expect(h.announce).toHaveBeenCalledTimes(1)
  })

  it('given a blank title, when the path changes, then nothing is announced', () => {
    document.title = '  '

    visit('/workspace/app-b')

    expect(h.announce).not.toHaveBeenCalled()
  })
})
