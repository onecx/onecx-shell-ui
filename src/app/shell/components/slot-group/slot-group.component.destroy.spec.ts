import { TestBed } from '@angular/core/testing'

import { ResizedEventType, TopicResizedEventType } from '@onecx/integration-interface'

import { createSlotGroup, fakeSlotGroupEnvironment, ResizeObserverMock } from './slot-group-test-setup.harness'

describe('SlotGroupComponent destroy', () => {
  let published: TopicResizedEventType[]

  beforeEach(() => {
    vi.useFakeTimers()
    const topic = fakeSlotGroupEnvironment()
    published = []
    topic.subscribe((event) => published.push(event))
  })

  afterEach(() => {
    TestBed.resetTestingModule()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('given a pending size change, when destroyed before the debounce elapses, then nothing is published', () => {
    const fixture = createSlotGroup()
    vi.advanceTimersByTime(1000)
    published.length = 0
    const observer = ResizeObserverMock.observing(fixture.nativeElement)
    expect(observer).toBeDefined()
    ;(observer as ResizeObserverMock).resize(200, 100)

    fixture.destroy()
    vi.advanceTimersByTime(1000)

    expect(published.filter((event) => event.type === ResizedEventType.SLOT_GROUP_RESIZED)).toEqual([])
  })
})
