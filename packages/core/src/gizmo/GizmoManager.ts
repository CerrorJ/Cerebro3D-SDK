import type { Object3D, PerspectiveCamera, Scene } from 'three'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import type { EventBus } from '../events/EventBus'
import type { SelectionSnapshot } from '../interaction/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { ControlsManager } from '../controls/ControlsManager'
import type { RendererManager } from '../render/RendererManager'
import type { ObjectManager } from '../scene/ObjectManager'
import type { GizmoMode, GizmoSpace, GizmoState } from './types'

interface TransformControlsLike {
  enabled: boolean
  visible?: boolean
  object?: Object3D | undefined
  getHelper(): Object3D
  attach(object: Object3D): void
  detach(): void
  setMode(mode: GizmoMode): void
  setSpace(space: GizmoSpace): void
  addEventListener(
    type: 'dragging-changed',
    listener: (event: { value: boolean }) => void
  ): void
  removeEventListener(
    type: 'dragging-changed',
    listener: (event: { value: boolean }) => void
  ): void
  dispose(): void
}

interface GizmoManagerOptions {
  createControls?: (
    camera: PerspectiveCamera,
    domElement: RendererManager['domElement']
  ) => TransformControlsLike
}

export class GizmoManager implements LifecycleParticipant {
  private stateValue: GizmoState = {
    enabled: false,
    mode: 'translate',
    space: 'world',
    attachedObjectId: null,
    attachedObjectName: null,
    dragging: false,
  }

  private controls: TransformControlsLike | null = null
  private controlsHelper: Object3D | null = null
  private orbitEnabledBeforeDrag: boolean | null = null
  private readonly createControls

  constructor(
    private readonly eventBus: EventBus,
    private readonly camera: PerspectiveCamera,
    private readonly rendererManager: RendererManager,
    private readonly controlsManager: ControlsManager,
    private readonly objectManager: ObjectManager,
    private readonly scene: Scene,
    private readonly getSelectionSnapshot: () => Readonly<SelectionSnapshot> | null,
    options: GizmoManagerOptions = {}
  ) {
    this.createControls =
      options.createControls ??
      ((activeCamera, domElement) =>
        new TransformControls(activeCamera, domElement) as unknown as TransformControlsLike)
  }

  public get state(): Readonly<GizmoState> {
    return { ...this.stateValue }
  }

  public init(): void {
    const controls = this.createControls(this.camera, this.rendererManager.domElement)
    this.controls = controls
    this.controlsHelper = controls.getHelper()
    this.markControlsHelperIgnored(this.controlsHelper)
    controls.setMode(this.stateValue.mode)
    controls.setSpace(this.stateValue.space)
    controls.enabled = this.stateValue.enabled
    controls.visible = this.stateValue.enabled
    controls.addEventListener('dragging-changed', this.handleDraggingChanged)
    this.scene.add(this.controlsHelper)
    this.eventBus.on('selectionChanged', this.handleSelectionChanged)
  }

  public dispose(): void {
    this.eventBus.off('selectionChanged', this.handleSelectionChanged)

    if (!this.controls) {
      return
    }

    this.restoreOrbitControls()
    this.controls.removeEventListener('dragging-changed', this.handleDraggingChanged)
    this.controls.detach()
    if (this.controlsHelper) {
      this.scene.remove(this.controlsHelper)
      this.controlsHelper = null
    }
    this.controls.dispose()
    this.controls = null
    this.stateValue = {
      ...this.stateValue,
      enabled: false,
      attachedObjectId: null,
      attachedObjectName: null,
      dragging: false,
    }
  }

  public setEnabled(enabled: boolean): void {
    this.stateValue = {
      ...this.stateValue,
      enabled,
    }

    if (!this.controls) {
      return
    }

    this.controls.enabled = enabled
    this.controls.visible = enabled

    if (!enabled) {
      this.detach()
      return
    }

    this.attachSelection()
  }

  public setMode(mode: GizmoMode): void {
    this.stateValue = {
      ...this.stateValue,
      mode,
    }

    this.controls?.setMode(mode)
  }

  public setSpace(space: GizmoSpace): void {
    this.stateValue = {
      ...this.stateValue,
      space,
    }

    this.controls?.setSpace(space)
  }

  public attachByName(name: string): boolean {
    if (!this.stateValue.enabled) {
      return false
    }

    const object = this.objectManager.findByName(name)

    if (!object || !this.isAttachableObject(object)) {
      return false
    }

    this.attachObject(object)
    return true
  }

  public attachSelection(): boolean {
    if (!this.stateValue.enabled) {
      return false
    }

    const selection = this.getSelectionSnapshot()

    if (!selection) {
      this.detach()
      return false
    }

    const object = this.objectManager.findById(selection.objectId)

    if (!object || !this.isAttachableObject(object)) {
      this.detach()
      return false
    }

    this.attachObject(object)
    return true
  }

  public detach(): void {
    if (this.controls) {
      this.controls.detach()
    }

    this.restoreOrbitControls()
    this.stateValue = {
      ...this.stateValue,
      attachedObjectId: null,
      attachedObjectName: null,
      dragging: false,
    }
  }

  private attachObject(object: Object3D): void {
    if (!this.controls) {
      return
    }

    this.controls.attach(object)
    this.stateValue = {
      ...this.stateValue,
      attachedObjectId: object.uuid,
      attachedObjectName: object.name.length > 0 ? object.name : null,
    }
  }

  private handleSelectionChanged = (selection: SelectionSnapshot | null): void => {
    if (!this.stateValue.enabled) {
      return
    }

    if (!selection) {
      this.detach()
      return
    }

    const object = this.objectManager.findById(selection.objectId)

    if (!object || !this.isAttachableObject(object)) {
      this.detach()
      return
    }

    this.attachObject(object)
  }

  private handleDraggingChanged = (event: { value: boolean }): void => {
    const dragging = event.value === true

    if (dragging) {
      this.disableOrbitControlsForDrag()
    } else {
      this.restoreOrbitControls()
    }

    this.stateValue = {
      ...this.stateValue,
      dragging,
    }
  }

  private disableOrbitControlsForDrag(): void {
    if (!this.controlsManager.isReady) {
      return
    }

    const orbitControls = this.controlsManager.orbitControls

    if (this.orbitEnabledBeforeDrag === null) {
      this.orbitEnabledBeforeDrag = orbitControls.enabled
    }

    orbitControls.enabled = false
  }

  private restoreOrbitControls(): void {
    if (!this.controlsManager.isReady) {
      this.orbitEnabledBeforeDrag = null
      return
    }

    const orbitControls = this.controlsManager.orbitControls

    if (this.orbitEnabledBeforeDrag !== null) {
      orbitControls.enabled = this.orbitEnabledBeforeDrag
    }

    this.orbitEnabledBeforeDrag = null
  }

  private markControlsHelperIgnored(helper: Object3D): void {
    helper.traverse((node) => {
      node.userData.c3dIgnoreInteraction = true
    })
  }

  private isAttachableObject(object: Object3D): boolean {
    let current: Object3D | null = object

    while (current) {
      if (current.userData.c3dIgnoreInteraction === true) {
        return false
      }

      current = current.parent
    }

    return true
  }
}
