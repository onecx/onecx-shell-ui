import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  EventEmitter,
  inject,
  input,
  OnDestroy,
  OnInit
} from '@angular/core'
import { AngularRemoteComponentsModule } from '@onecx/angular-remote-components'
import {
  ResizedEventsTopic,
  SlotGroupResizedEvent,
  RequestedEventsChangedEvent,
  ResizedEventType
} from '@onecx/integration-interface'
import { BehaviorSubject, debounceTime, filter, Subscription } from 'rxjs'
import { NgClassInputType, normalizeClassesToString } from '../../utils/normalize-classes.utils'

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'ocx-shell-slot-group[name]',
  templateUrl: './slot-group.component.html',
  styleUrl: './slot-group.component.scss',
  imports: [AngularRemoteComponentsModule],
  host: {
    '[attr.name]': 'name()',
    '[class]': '"flex justify-between " + computedSlotGroupClasses()',
    '[style]': 'slotGroupStyles()'
  },
  standalone: true
})
export class SlotGroupComponent implements OnInit, OnDestroy {
  name = input.required<string>()

  direction = input<'row' | 'row-reverse' | 'column' | 'column-reverse'>('row')

  slotStyles = input<{ [key: string]: any }>({})

  slotClasses = input<NgClassInputType>('')

  slotInputs = input<Record<string, unknown>>({})

  slotOutputs = input<Record<string, EventEmitter<any>>>({})

  slotGroupStyles = input<{ [key: string]: any }>({})

  slotGroupClasses = input<NgClassInputType>('')

  // Compute slot-group classes with direction
  computedSlotGroupClasses = computed(() => {
    const directionClasses = {
      row: 'flex-row w-full',
      'row-reverse': 'flex-row-reverse w-full',
      column: 'flex-col h-full',
      'column-reverse': 'flex-col-reverse h-full'
    }

    const baseClasses = directionClasses[this.direction()]
    const customClasses = normalizeClassesToString(this.slotGroupClasses())

    return `${baseClasses} ${customClasses}`.trim()
  })

  // Compute slot classes with direction
  computedSlotClasses = computed(() => {
    const directionClasses = {
      row: 'flex-row',
      'row-reverse': 'flex-row-reverse',
      column: 'flex-col',
      'column-reverse': 'flex-col-reverse'
    }

    const baseClasses = directionClasses[this.direction()]
    const customClasses = normalizeClassesToString(this.slotClasses())

    return `${baseClasses} ${customClasses}`.trim()
  })

  // we need to control one input of the slots individually later
  slotInputsStart = computed(() => {
    return {
      slotGroupName: this.name(),
      ...this.slotInputs()
    }
  })

  slotInputsCenter = computed(() => {
    return {
      slotGroupName: this.name(),
      ...this.slotInputs()
    }
  })

  slotInputsEnd = computed(() => {
    return {
      slotGroupName: this.name(),
      ...this.slotInputs()
    }
  })

  private readonly subscriptions: Subscription[] = []

  private resizeObserver: ResizeObserver | undefined
  private readonly componentSize$ = new BehaviorSubject<{ width: number; height: number }>({
    width: -1,
    height: -1
  })
  private readonly resizeDebounceTimeMs = 100

  private readonly resizedEventsTopic = new ResizedEventsTopic()
  private readonly requestedEventsChanged$ = this.resizedEventsTopic.pipe(
    filter((event): event is RequestedEventsChangedEvent => event.type === ResizedEventType.REQUESTED_EVENTS_CHANGED)
  )

  private readonly elementRef = inject(ElementRef)

  ngOnInit(): void {
    this.observeSlotSizeChanges()
  }

  ngOnDestroy(): void {
    // Unsubscribe first: completing the size stream would make debounceTime emit a pending size
    this.subscriptions.forEach((sub) => sub.unsubscribe())
    this.resizeObserver?.disconnect()
    this.componentSize$.complete()
    this.resizedEventsTopic.destroy()
  }

  private observeSlotSizeChanges() {
    this.resizeObserver = new ResizeObserver((entries) => this.updateComponentSize(entries[0]))

    const sizeChangedSub = this.componentSize$
      .pipe(debounceTime(this.resizeDebounceTimeMs))
      .subscribe((size) => this.publishSlotGroupResized(size))

    this.resizeObserver.observe(this.elementRef.nativeElement)

    const requestedEventsChangedSub = this.requestedEventsChanged$.subscribe((event) => this.answerSizeRequest(event))

    this.subscriptions.push(sizeChangedSub, requestedEventsChangedSub)
  }

  private updateComponentSize(entry: ResizeObserverEntry | undefined) {
    if (!entry) return

    const { width, height } = entry.contentRect
    this.componentSize$.next({ width, height })
  }

  private answerSizeRequest({ payload }: RequestedEventsChangedEvent) {
    if (payload.type !== ResizedEventType.SLOT_GROUP_RESIZED || payload.name !== this.name()) return

    this.publishSlotGroupResized(this.componentSize$.getValue())
  }

  private publishSlotGroupResized({ width, height }: { width: number; height: number }) {
    const slotGroupResizedEvent: SlotGroupResizedEvent = {
      type: ResizedEventType.SLOT_GROUP_RESIZED,
      payload: {
        slotGroupName: this.name(),
        slotGroupDetails: { width, height }
      }
    }
    this.resizedEventsTopic.publish(slotGroupResizedEvent)
  }
}
