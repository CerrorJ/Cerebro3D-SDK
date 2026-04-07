import { Camera, Color, PerspectiveCamera, Scene, Vector2, type Object3D } from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js'
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import type { EventBus } from '../events/EventBus'
import type { HighlightState } from '../highlight/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { RendererManager } from '../render/RendererManager'
import type { ObjectManager } from '../scene/ObjectManager'
import type { PostProcessingState } from './types'

interface EffectComposerLike {
  addPass(pass: ComposerPassLike): void
  render(): void
  setSize(width: number, height: number): void
  setPixelRatio(pixelRatio: number): void
  dispose?(): void
}

interface ComposerPassLike {
  enabled?: boolean
}

interface RenderPassLike extends ComposerPassLike {
  scene: Scene
  camera: Camera
}

interface UnrealBloomPassLike extends ComposerPassLike {
  strength: number
  radius: number
  threshold: number
}

interface FXAAPassLike extends ComposerPassLike {
  setSize(width: number, height: number): void
}

interface OutlinePassLike extends ComposerPassLike {
  selectedObjects: Object3D[]
  visibleEdgeColor: Color
  hiddenEdgeColor: Color
  edgeStrength: number
}

interface PostProcessingManagerOptions {
  createComposer?: (renderer: RendererManager['instance']) => EffectComposerLike
  createRenderPass?: (scene: Scene, camera: PerspectiveCamera) => RenderPassLike
  createBloomPass?: (
    resolution: Vector2,
    strength: number,
    radius: number,
    threshold: number
  ) => UnrealBloomPassLike
  createFxaaPass?: () => FXAAPassLike
  createOutlinePass?: (
    resolution: Vector2,
    scene: Scene,
    camera: PerspectiveCamera
  ) => OutlinePassLike
}

/**
 * 统一维护基础后处理管线。
 * 当前阶段先接入 composer、RenderPass、Bloom 与 FXAA。
 */
export class PostProcessingManager implements LifecycleParticipant {
  private stateValue: PostProcessingState = {
    enabled: false,
    outlineEnabled: false,
    bloomEnabled: false,
    fxaaEnabled: false,
    bloomStrength: 0.8,
    bloomRadius: 0.2,
    bloomThreshold: 0.85,
  }

  private composer: EffectComposerLike | null = null
  private renderPass: RenderPassLike | null = null
  private hoverOutlinePass: OutlinePassLike | null = null
  private selectionOutlinePass: OutlinePassLike | null = null
  private bloomPass: UnrealBloomPassLike | null = null
  private fxaaPass: FXAAPassLike | null = null

  private readonly createComposer
  private readonly createRenderPass
  private readonly createOutlinePass
  private readonly createBloomPass
  private readonly createFxaaPass

  constructor(
    private readonly eventBus: EventBus,
    private readonly rendererManager: RendererManager,
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    private readonly objectManager: ObjectManager,
    private readonly getHighlightState: () => Readonly<HighlightState>,
    options: PostProcessingManagerOptions = {}
  ) {
    this.createComposer = options.createComposer ?? ((renderer) => new EffectComposer(renderer))
    this.createRenderPass =
      options.createRenderPass ?? ((sceneGraph, activeCamera) => new RenderPass(sceneGraph, activeCamera))
    this.createOutlinePass =
      options.createOutlinePass ??
      ((resolution, sceneGraph, activeCamera) =>
        new OutlinePass(resolution, sceneGraph, activeCamera) as unknown as OutlinePassLike)
    this.createBloomPass =
      options.createBloomPass ??
      ((resolution, strength, radius, threshold) =>
        new UnrealBloomPass(resolution, strength, radius, threshold))
    this.createFxaaPass = options.createFxaaPass ?? (() => new FXAAPass())
  }

  /**
   * 当前后处理状态快照。
   */
  public get state(): Readonly<PostProcessingState> {
    return { ...this.stateValue }
  }

  public init(): void {
    const renderer = this.rendererManager.instance
    this.composer = this.createComposer(renderer)
    this.renderPass = this.createRenderPass(this.scene, this.camera)
    this.hoverOutlinePass = this.createOutlinePass(new Vector2(1, 1), this.scene, this.camera)
    this.selectionOutlinePass = this.createOutlinePass(
      new Vector2(1, 1),
      this.scene,
      this.camera
    )
    this.bloomPass = this.createBloomPass(
      new Vector2(1, 1),
      this.stateValue.bloomStrength,
      this.stateValue.bloomRadius,
      this.stateValue.bloomThreshold
    )
    this.fxaaPass = this.createFxaaPass()

    this.hoverOutlinePass.edgeStrength = 4
    this.selectionOutlinePass.edgeStrength = 6
    this.hoverOutlinePass.enabled = false
    this.selectionOutlinePass.enabled = false
    this.bloomPass.enabled = this.stateValue.bloomEnabled
    this.fxaaPass.enabled = this.stateValue.fxaaEnabled

    const renderPass = this.renderPass
    const hoverOutlinePass = this.hoverOutlinePass
    const selectionOutlinePass = this.selectionOutlinePass
    const bloomPass = this.bloomPass
    const fxaaPass = this.fxaaPass

    this.composer.addPass(renderPass)
    this.composer.addPass(hoverOutlinePass)
    this.composer.addPass(selectionOutlinePass)
    this.composer.addPass(bloomPass)
    this.composer.addPass(fxaaPass)

    this.eventBus.on('resize', this.handleResize)
  }

  public dispose(): void {
    this.eventBus.off('resize', this.handleResize)
    this.composer?.dispose?.()
    this.composer = null
    this.renderPass = null
    this.hoverOutlinePass = null
    this.selectionOutlinePass = null
    this.bloomPass = null
    this.fxaaPass = null
  }

  /**
   * 通过后处理管线渲染；若全局未启用则回退到原始 renderer。
   */
  public render(): void {
    if (!this.stateValue.enabled || !this.composer || !this.renderPass) {
      this.rendererManager.render(this.scene, this.camera)
      return
    }

    this.renderPass.scene = this.scene
    this.renderPass.camera = this.camera
    this.syncOutlinePasses()
    this.composer.render()
  }

  public setEnabled(enabled: boolean): void {
    this.stateValue = {
      ...this.stateValue,
      enabled,
    }
  }

  public setBloomEnabled(enabled: boolean): void {
    this.stateValue = {
      ...this.stateValue,
      bloomEnabled: enabled,
    }

    if (this.bloomPass) {
      this.bloomPass.enabled = enabled
    }
  }

  public setFxaaEnabled(enabled: boolean): void {
    this.stateValue = {
      ...this.stateValue,
      fxaaEnabled: enabled,
    }

    if (this.fxaaPass) {
      this.fxaaPass.enabled = enabled
    }
  }

  public setBloomStrength(strength: number): void {
    this.stateValue = {
      ...this.stateValue,
      bloomStrength: clampNumber(strength, 0, 3),
    }

    if (this.bloomPass) {
      this.bloomPass.strength = this.stateValue.bloomStrength
    }
  }

  public setBloomRadius(radius: number): void {
    this.stateValue = {
      ...this.stateValue,
      bloomRadius: clampNumber(radius, 0, 1),
    }

    if (this.bloomPass) {
      this.bloomPass.radius = this.stateValue.bloomRadius
    }
  }

  public setBloomThreshold(threshold: number): void {
    this.stateValue = {
      ...this.stateValue,
      bloomThreshold: clampNumber(threshold, 0, 1),
    }

    if (this.bloomPass) {
      this.bloomPass.threshold = this.stateValue.bloomThreshold
    }
  }

  public setOutlineEnabled(enabled: boolean): void {
    this.stateValue = {
      ...this.stateValue,
      outlineEnabled: enabled,
    }
  }

  private handleResize = (width: number, height: number): void => {
    if (!this.composer) {
      return
    }

    const pixelRatio = this.rendererManager.instance.getPixelRatio()
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(width, height)
    this.fxaaPass?.setSize(width * pixelRatio, height * pixelRatio)
  }

  private syncOutlinePasses(): void {
    const highlightState = this.getHighlightState()

    this.syncOutlinePass(
      this.hoverOutlinePass,
      this.stateValue.outlineEnabled && highlightState.hoverEnabled,
      highlightState.hoveredObjectId,
      highlightState.hoverColor
    )
    this.syncOutlinePass(
      this.selectionOutlinePass,
      this.stateValue.outlineEnabled && highlightState.selectionEnabled,
      highlightState.selectedObjectId,
      highlightState.selectionColor
    )
  }

  private syncOutlinePass(
    outlinePass: OutlinePassLike | null,
    enabled: boolean,
    objectId: string | null,
    color: string
  ): void {
    if (!outlinePass) {
      return
    }

    const targetObject = objectId ? this.objectManager.findById(objectId) : null
    outlinePass.enabled = enabled && targetObject !== null
    outlinePass.selectedObjects = targetObject ? [targetObject] : []

    const visibleColor = new Color(color)
    outlinePass.visibleEdgeColor.copy(visibleColor)
    outlinePass.hiddenEdgeColor.copy(visibleColor).multiplyScalar(0.35)
  }
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min
  }

  return Math.min(max, Math.max(min, value))
}
