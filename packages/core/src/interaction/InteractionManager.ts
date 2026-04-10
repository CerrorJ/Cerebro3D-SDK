import type { Intersection, Object3D } from 'three'
import { Raycaster, Vector2 } from 'three'
import type { EngineContext } from '../core/EngineContext'
import { CameraManager } from '../camera/CameraManager'
import { ObjectManager } from '../scene/ObjectManager'
import { RendererManager } from '../render/RendererManager'
import type { InteractionHitSnapshot } from './types'

/**
 * 统一管理拾取与基础 pointer 交互事件。
 */
export class InteractionManager {
  private readonly raycaster = new Raycaster()
  private readonly pointer = new Vector2()
  private hoveredObjectId: string | null = null
  private pickableObjectsCache: Object3D[] | null = null
  private pickableObjectsDirty = true

  constructor(
    private readonly context: EngineContext,
    private readonly cameraManager: CameraManager,
    private readonly rendererManager: RendererManager,
    private readonly objectManager: ObjectManager
  ) {}

  public init(): void {
    const domElement = this.rendererManager.domElement
    domElement.addEventListener('pointermove', this.handlePointerMove)
    domElement.addEventListener('pointerleave', this.handlePointerLeave)
    domElement.addEventListener('click', this.handleClick)
    domElement.addEventListener('dblclick', this.handleDoubleClick)
    this.context.eventBus.on('sceneGraphChanged', this.handleSceneGraphChanged)
  }

  public dispose(): void {
    const domElement = this.rendererManager.domElement
    domElement.removeEventListener('pointermove', this.handlePointerMove)
    domElement.removeEventListener('pointerleave', this.handlePointerLeave)
    domElement.removeEventListener('click', this.handleClick)
    domElement.removeEventListener('dblclick', this.handleDoubleClick)
    this.context.eventBus.off('sceneGraphChanged', this.handleSceneGraphChanged)

    this.pickableObjectsCache = null
    this.pickableObjectsDirty = true
    this.clearHoverState()
  }

  private handlePointerMove = (event: PointerEvent): void => {
    const hit = this.pickAtClientPosition(event.clientX, event.clientY)
    const nextHoveredObjectId = hit?.objectId ?? null

    if (nextHoveredObjectId === this.hoveredObjectId) {
      return
    }

    this.hoveredObjectId = nextHoveredObjectId
    this.context.eventBus.emit('objectHovered', hit)
  }

  private handleClick = (event: MouseEvent): void => {
    const hit = this.pickAtClientPosition(event.clientX, event.clientY)
    this.context.eventBus.emit('objectClicked', hit)
  }

  private handlePointerLeave = (): void => {
    this.clearHoverState()
  }

  private handleDoubleClick = (event: MouseEvent): void => {
    const hit = this.pickAtClientPosition(event.clientX, event.clientY)
    this.context.eventBus.emit('objectDoubleClicked', hit)
  }

  private pickAtClientPosition(
    clientX: number,
    clientY: number
  ): InteractionHitSnapshot | null {
    const domElement = this.rendererManager.domElement
    const rect = domElement.getBoundingClientRect()
    const pickableObjects = this.collectPickableObjects()

    if (pickableObjects.length === 0 || rect.width <= 0 || rect.height <= 0) {
      return null
    }

    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1

    this.raycaster.setFromCamera(this.pointer, this.cameraManager.activeCamera)
    const hit = this.raycaster.intersectObjects(pickableObjects, true)[0]

    if (!hit) {
      return null
    }

    return this.toInteractionHitSnapshot(hit, clientX, clientY)
  }

  private collectPickableObjects(): Object3D[] {
    if (!this.pickableObjectsDirty && this.pickableObjectsCache) {
      return this.pickableObjectsCache
    }

    const candidates: Object3D[] = []

    this.objectManager.traverse((object) => {
      if (this.isPickableObject(object)) {
        candidates.push(object)
      }
    })

    this.pickableObjectsCache = candidates
    this.pickableObjectsDirty = false
    return candidates
  }

  private isPickableObject(object: Object3D): boolean {
    if (!object.visible || object.parent === null || object.type === 'Scene') {
      return false
    }

    if (
      this.isInteractionIgnoredObject(object) ||
      this.hasInteractionIgnoredAncestor(object)
    ) {
      return false
    }

    return 'raycast' in object && typeof object.raycast === 'function'
  }

  private toInteractionHitSnapshot(
    hit: Intersection<Object3D>,
    clientX: number,
    clientY: number
  ): InteractionHitSnapshot {
    const target = this.resolveInteractiveTarget(hit.object)

    return {
      objectId: target.uuid,
      name: target.name.length > 0 ? target.name : null,
      type: target.type,
      point: [hit.point.x, hit.point.y, hit.point.z],
      distance: hit.distance,
      clientX,
      clientY,
    }
  }

  private resolveInteractiveTarget(object: Object3D): Object3D {
    let current: Object3D | null = object
    let fallbackTarget = object

    while (current && current.parent) {
      if (!this.isInteractionIgnoredObject(current)) {
        fallbackTarget = current
      }

      if (current.name.length > 0) {
        return current
      }

      if (current.parent.type === 'Scene') {
        return fallbackTarget
      }

      current = current.parent
    }

    return fallbackTarget
  }

  private hasInteractionIgnoredAncestor(object: Object3D): boolean {
    let current = object.parent

    while (current) {
      if (this.isInteractionIgnoredObject(current)) {
        return true
      }

      current = current.parent
    }

    return false
  }

  private isInteractionIgnoredObject(object: Object3D): boolean {
    return (
      object.type.endsWith('Helper') ||
      object.type.includes('Light') ||
      object.userData?.c3dIgnoreInteraction === true
    )
  }

  private clearHoverState(): void {
    if (this.hoveredObjectId === null) {
      return
    }

    this.hoveredObjectId = null
    this.context.eventBus.emit('objectHovered', null)
  }

  private handleSceneGraphChanged = (): void => {
    this.pickableObjectsCache = null
    this.pickableObjectsDirty = true
    this.clearHoverState()
  }
}
