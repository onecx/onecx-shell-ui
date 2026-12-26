import { EventEmitter } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'

import { childSlots, createSlotGroup, fakeSlotGroupEnvironment } from './slot-group-test-setup.harness'
import { SlotGroupComponent } from './slot-group.component'

function slotInputs(fixture: ComponentFixture<SlotGroupComponent>) {
  return childSlots(fixture).map((slot) => slot.inputs())
}

function slotOutputs(fixture: ComponentFixture<SlotGroupComponent>) {
  return childSlots(fixture).map((slot) => slot.outputs())
}

describe('SlotGroupComponent slot inputs and outputs', () => {
  let fixture: ComponentFixture<SlotGroupComponent>

  beforeEach(() => {
    fakeSlotGroupEnvironment()
    fixture = createSlotGroup()
  })

  afterEach(() => {
    TestBed.resetTestingModule()
    jest.restoreAllMocks()
  })

  it('given no slot inputs, when rendered, then every slot receives only the group name', () => {
    const expected = { slotGroupName: 'test-slot' }

    expect(slotInputs(fixture)).toEqual([expected, expected, expected])
  })

  it('given slot inputs, when rendered, then every slot receives them with the group name', () => {
    fixture.componentRef.setInput('slotInputs', { data: 'test' })
    fixture.detectChanges()

    const expected = { slotGroupName: 'test-slot', data: 'test' }
    expect(slotInputs(fixture)).toEqual([expected, expected, expected])
  })

  it('given a new group name, when rendered, then every slot receives that name', () => {
    fixture.componentRef.setInput('name', 'slot-group-1')
    fixture.detectChanges()

    const expected = { slotGroupName: 'slot-group-1' }
    expect(slotInputs(fixture)).toEqual([expected, expected, expected])
  })

  it('given no slot outputs, when rendered, then every slot receives none', () => {
    expect(slotOutputs(fixture)).toEqual([{}, {}, {}])
  })

  it('given slot outputs, when rendered, then every slot receives them', () => {
    const outputs = { event: new EventEmitter<void>() }

    fixture.componentRef.setInput('slotOutputs', outputs)
    fixture.detectChanges()

    expect(slotOutputs(fixture)).toEqual([outputs, outputs, outputs])
  })
})
