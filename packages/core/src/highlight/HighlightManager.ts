import { Color, type ColorRepresentation } from 'three'
import type { EngineContext } from '../core/EngineContext'
import type { InteractionHitSnapshot, SelectionSnapshot } from '../interaction/types'
import type { MaterialManager } from '../materials/MaterialManager'
import type { HighlightState } from './types'

/**
 * 在交互与选择事件之上维护 hover / selection 高亮。
 */
export class HighlightManager {
  private stateSnapshot: HighlightState = {
    hoverEnabled: true,
    selectionEnabled: true,
    hoverColor: '#7fd0ff',
    selectionColor: '#ffb84d',
    hoveredObjectId: null,
    selectedObjectId: null,
  }

  constructor(
    private readonly context: EngineContext,
    private readonly materialManager: MaterialManager
  ) {}

  public init(): void {
    this.context.eventBus.on('objectHovered', this.handleObjectHovered)
    this.context.eventBus.on('selectionChanged', this.handleSelectionChanged)
  }

  public dispose(): void {
    this.context.eventBus.off('objectHovered', this.handleObjectHovered)
    this.context.eventBus.off('selectionChanged', this.handleSelectionChanged)
    this.clear()
  }

  public clear(): void {
    if (this.stateSnapshot.hoveredObjectId) {
      this.materialManager.clearScopedById(
        'highlight:hover',
        this.stateSnapshot.hoveredObjectId
      )
    }

    if (this.stateSnapshot.selectedObjectId) {
      this.materialManager.clearScopedById(
        'highlight:selection',
        this.stateSnapshot.selectedObjectId
      )
    }

    this.stateSnapshot.hoveredObjectId = null
    this.stateSnapshot.selectedObjectId = null
  }

  public setHoverEnabled(enabled: boolean): void {
    if (this.stateSnapshot.hoverEnabled === enabled) {
      return
    }

    this.stateSnapshot.hoverEnabled = enabled
    this.syncHoverHighlight()
  }

  public setSelectionEnabled(enabled: boolean): void {
    if (this.stateSnapshot.selectionEnabled === enabled) {
      return
    }

    this.stateSnapshot.selectionEnabled = enabled
    this.syncSelectionHighlight()
  }

  public setHoverColor(color: ColorRepresentation): void {
    this.stateSnapshot.hoverColor = this.normalizeColor(color)
    this.syncHoverHighlight()
  }

  public setSelectionColor(color: ColorRepresentation): void {
    this.stateSnapshot.selectionColor = this.normalizeColor(color)
    this.syncSelectionHighlight()
  }

  public get state(): Readonly<HighlightState> {
    return { ...this.stateSnapshot }
  }

  private handleObjectHovered = (payload: InteractionHitSnapshot | null): void => {
    if (payload?.objectId === this.stateSnapshot.hoveredObjectId) {
      return
    }

    if (this.stateSnapshot.hoveredObjectId) {
      this.materialManager.clearScopedById(
        'highlight:hover',
        this.stateSnapshot.hoveredObjectId
      )
    }

    this.stateSnapshot.hoveredObjectId = payload?.objectId ?? null
    this.syncHoverHighlight()
  }

  private handleSelectionChanged = (payload: SelectionSnapshot | null): void => {
    if (payload?.objectId === this.stateSnapshot.selectedObjectId) {
      return
    }

    if (this.stateSnapshot.selectedObjectId) {
      this.materialManager.clearScopedById(
        'highlight:selection',
        this.stateSnapshot.selectedObjectId
      )
    }

    this.stateSnapshot.selectedObjectId = payload?.objectId ?? null
    this.syncSelectionHighlight()
  }

  private syncHoverHighlight(): void {
    const hoveredObjectId = this.stateSnapshot.hoveredObjectId

    if (!hoveredObjectId) {
      return
    }

    if (!this.stateSnapshot.hoverEnabled) {
      this.materialManager.clearScopedById('highlight:hover', hoveredObjectId)
      return
    }

    this.materialManager.applyScopedColorById(
      'highlight:hover',
      hoveredObjectId,
      this.stateSnapshot.hoverColor
    )
  }

  private syncSelectionHighlight(): void {
    const selectedObjectId = this.stateSnapshot.selectedObjectId

    if (!selectedObjectId) {
      return
    }

    if (!this.stateSnapshot.selectionEnabled) {
      this.materialManager.clearScopedById('highlight:selection', selectedObjectId)
      return
    }

    this.materialManager.applyScopedColorById(
      'highlight:selection',
      selectedObjectId,
      this.stateSnapshot.selectionColor
    )
  }

  private normalizeColor(color: ColorRepresentation): string {
    return `#${new Color(color).getHexString()}`
  }
}
