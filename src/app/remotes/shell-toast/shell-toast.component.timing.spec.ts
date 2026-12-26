import {
  advance,
  createShellToast,
  expireInfoToast,
  showToast,
  toastElements,
  useShellToastTestBed
} from './shell-toast.component.harness'

function publishTenTimes(publish: () => void) {
  Array.from({ length: 10 }).forEach(publish)
}

describe('OneCXShellToastComponent toast lifetime', () => {
  useShellToastTestBed()

  it('given an error toast, when 60 s pass, then it is still open', async () => {
    const { fixture } = await showToast('error')

    await advance(fixture, 60000)

    expect(toastElements(fixture)).toHaveLength(1)
  })

  it('given an info toast, when 9 s pass, then it is still open', async () => {
    const { fixture } = await showToast('info')

    await advance(fixture, 9000)

    expect(toastElements(fixture)).toHaveLength(1)
  })

  it('given an info toast, when its life is over, then it is closed', async () => {
    const { fixture } = await showToast('info')

    await expireInfoToast(fixture)

    expect(toastElements(fixture)).toHaveLength(0)
  })

  it('given an open toast, when identical messages are published, then they are not stacked', async () => {
    const { fixture, portalMessages } = createShellToast()

    publishTenTimes(() => portalMessages.error({ summaryKey: 'SAME', detailKey: 'SAME_D' }))
    await advance(fixture, 1)

    expect(toastElements(fixture)).toHaveLength(1)
  })
})
