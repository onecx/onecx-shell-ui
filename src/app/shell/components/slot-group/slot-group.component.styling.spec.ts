import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed'
import { ComponentFixture, TestBed } from '@angular/core/testing'

import { createSlotGroup, fakeSlotGroupEnvironment, slotElements, sortedClasses } from './slot-group-test-setup.harness'
import { SlotGroupComponent } from './slot-group.component'
import { SlotGroupHarness } from './slot-group.harness'

function hostClasses(fixture: ComponentFixture<SlotGroupComponent>): string[] {
  return sortedClasses((fixture.nativeElement as HTMLElement).classList)
}

function slotClassLists(fixture: ComponentFixture<SlotGroupComponent>): string[][] {
  return slotElements(fixture).map((slot) => sortedClasses(slot.classList))
}

function expectedSlotClassLists(...classes: string[]): string[][] {
  const shared = ['flex', 'items-center', ...classes]
  return [shared, [...shared, 'grow'], shared].map(sortedClasses)
}

describe('SlotGroupComponent styling', () => {
  let fixture: ComponentFixture<SlotGroupComponent>

  beforeEach(() => {
    fakeSlotGroupEnvironment()
    jest.spyOn(console, 'log').mockImplementation(() => undefined)
    fixture = createSlotGroup()
  })

  afterEach(() => {
    TestBed.resetTestingModule()
    jest.restoreAllMocks()
  })

  it.each([
    ['row', ['flex-row', 'w-full']],
    ['row-reverse', ['flex-row-reverse', 'w-full']],
    ['column', ['flex-col', 'h-full']],
    ['column-reverse', ['flex-col-reverse', 'h-full']]
  ])('given direction %s, when rendered, then the host has its classes', (direction, classes) => {
    fixture.componentRef.setInput('direction', direction)
    fixture.detectChanges()

    expect(hostClasses(fixture)).toEqual(sortedClasses(['flex', 'justify-between', ...classes]))
  })

  it('given no inputs, when rendered, then the host has the row classes only', () => {
    expect(hostClasses(fixture)).toEqual(sortedClasses(['flex', 'justify-between', 'flex-row', 'w-full']))
  })

  it.each([
    ['a string', 'first second', ['first', 'second']],
    ['an array', ['first', 'second'], ['first', 'second']],
    ['a set', new Set(['first', 'second']), ['first', 'second']],
    ['an object', { first: true, second: false, third: true }, ['first', 'third']]
  ])('given group classes as %s, when rendered, then the host has them', async (_type, input, classes) => {
    fixture.componentRef.setInput('slotGroupClasses', input)
    const harness = await TestbedHarnessEnvironment.harnessForFixture(fixture, SlotGroupHarness)

    const applied = await harness.getContainerGroupClasses()

    const expected = ['flex', 'justify-between', 'flex-row', 'w-full', ...classes]
    expect(sortedClasses(applied)).toEqual(sortedClasses(expected))
  })

  it('given no group styles, when rendered, then the host has no styles', () => {
    expect((fixture.nativeElement as HTMLElement).style).toHaveLength(0)
  })

  it('given group styles, when rendered, then the host has them', async () => {
    fixture.componentRef.setInput('slotGroupStyles', { color: 'blue', padding: '15px' })
    const harness = await TestbedHarnessEnvironment.harnessForFixture(fixture, SlotGroupHarness)

    const styles = await harness.getContainerStyles(['color', 'padding'])

    expect(styles).toEqual({ color: 'rgb(0, 0, 255)', padding: '15px' })
  })

  it('given no slot styles, when rendered, then the slots have no styles', () => {
    expect(slotElements(fixture).map((slot) => slot.style.length)).toEqual([0, 0, 0])
  })

  it('given slot styles, when rendered, then every slot has them', () => {
    fixture.componentRef.setInput('slotStyles', { color: 'red', 'font-size': '14px' })
    fixture.detectChanges()

    const styles = slotElements(fixture).map((slot) => [slot.style.color, slot.style.fontSize])

    expect(styles).toEqual([
      ['red', '14px'],
      ['red', '14px'],
      ['red', '14px']
    ])
  })

  it.each([
    ['row', 'flex-row'],
    ['row-reverse', 'flex-row-reverse'],
    ['column', 'flex-col'],
    ['column-reverse', 'flex-col-reverse']
  ])('given direction %s, when rendered, then every slot has its class', (direction, directionClass) => {
    fixture.componentRef.setInput('direction', direction)
    fixture.detectChanges()

    expect(slotClassLists(fixture)).toEqual(expectedSlotClassLists(directionClass))
  })

  it('given slot classes, when rendered, then every slot has them', () => {
    fixture.componentRef.setInput('slotClasses', 'custom-class another-class')
    fixture.detectChanges()

    expect(slotClassLists(fixture)).toEqual(expectedSlotClassLists('flex-row', 'custom-class', 'another-class'))
  })
})
