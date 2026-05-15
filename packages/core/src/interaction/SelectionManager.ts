import type { EngineContext } from '../core/EngineContext'
import type { InteractionHitSnapshot, SelectionSnapshot } from './types'

/**
 * 在交互命中事件之上维护当前选择状态。
 */
export class SelectionManager {
  private selection: SelectionSnapshot | null = null

  constructor(private readonly context: EngineContext) {}

  public init(): void {
    this.context.eventBus.on('objectClicked', this.handleObjectClicked)
  }

  public dispose(): void {
    this.context.eventBus.off('objectClicked', this.handleObjectClicked)

    if (this.selection === null) {
      return
    }

    this.selection = null
    this.context.eventBus.emit('selectionChanged', null)
  }

  public clear(): void {
    if (this.selection === null) {
      return
    }

    this.selection = null
    this.context.eventBus.emit('selectionChanged', null)
  }

  public select(selection: SelectionSnapshot): void {
    const nextSelection = { ...selection }

    if (this.isSameSelection(this.selection, nextSelection)) {
      return
    }

    this.selection = nextSelection
    this.context.eventBus.emit('selectionChanged', this.current)
  }

  public get current(): Readonly<SelectionSnapshot> | null {
    return this.selection ? { ...this.selection } : null
  }

  private handleObjectClicked = (payload: InteractionHitSnapshot | null): void => {
    if (!payload) {
      this.clear()
      return
    }

    this.select(payload)
  }

  private isSameSelection(
    previous: SelectionSnapshot | null,
    next: SelectionSnapshot | null
  ): boolean {
    if (previous === null || next === null) {
      return previous === next
    }

    return previous.objectId === next.objectId
  }
}
