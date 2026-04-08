import {
  ACESFilmicToneMapping,
  Camera,
  Color,
  LinearSRGBColorSpace,
  LinearToneMapping,
  NoToneMapping,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  type ToneMapping,
  Vector2,
  type Object3D,
} from 'three'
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
import type {
  PostProcessingAntiAliasingStyle,
  PostProcessingBloomStyle,
  PostProcessingOutlineStyle,
  PostProcessingOutputColorSpace,
  PostProcessingOutputStyle,
  PostProcessingPassOrder,
  PostProcessingPreset,
  PostProcessingQualityProfile,
  PostProcessingResolutionStrategy,
  PostProcessingState,
  PostProcessingToneMapping,
  PostProcessingVisualStyle,
} from './types'

interface EffectComposerLike {
  addPass(pass: ComposerPassLike): void
  passes?: ComposerPassLike[]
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
    preset: null,
    visualStyle: null,
    qualityProfile: null,
    passOrder: 'outline-before-bloom',
    resolutionStrategy: 'manual',
    resolutionScale: 1,
    effectiveResolutionScale: 1,
    bloomStyle: null,
    outlineStyle: null,
    outputStyle: null,
    antiAliasingStyle: null,
    toneMapping: 'none',
    toneMappingExposure: 1,
    outputColorSpace: 'srgb',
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
  private viewportWidth = 1
  private viewportHeight = 1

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

    this.syncPassSettings()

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
    this.syncComposerPassOrder()
    this.syncComposerResolution()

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
    this.updateState({
      enabled,
    })
  }

  public applyPreset(preset: PostProcessingPreset): void {
    this.stateValue = {
      ...getPostProcessingPresetState(preset),
      effectiveResolutionScale: this.stateValue.effectiveResolutionScale,
      preset,
    }
    this.syncResolvedResolutionScale()
    this.syncPassSettings()
  }

  public applyQualityProfile(profile: PostProcessingQualityProfile): void {
    this.updateState({
      qualityProfile: profile,
      resolutionStrategy: getResolutionStrategyForQualityProfile(profile),
      resolutionScale: getResolutionScaleForQualityProfile(profile),
    })
  }

  public applyVisualStyle(style: PostProcessingVisualStyle): void {
    this.updateState({
      visualStyle: style,
      ...getVisualStyleState(style),
    })
  }

  public applyAntiAliasingStyle(style: PostProcessingAntiAliasingStyle): void {
    this.updateState({
      visualStyle: null,
      antiAliasingStyle: style,
      ...getAntiAliasingStyleState(style),
    })
  }

  public setPassOrder(passOrder: PostProcessingPassOrder): void {
    this.updateState({
      visualStyle: null,
      passOrder,
    })
  }

  public setBloomEnabled(enabled: boolean): void {
    this.updateState({
      visualStyle: null,
      bloomEnabled: enabled,
    })
  }

  public setFxaaEnabled(enabled: boolean): void {
    this.updateState({
      visualStyle: null,
      antiAliasingStyle: null,
      fxaaEnabled: enabled,
    })
  }

  public setBloomStrength(strength: number): void {
    this.updateState({
      visualStyle: null,
      bloomStyle: null,
      bloomStrength: clampNumber(strength, 0, 3),
    })
  }

  public setBloomRadius(radius: number): void {
    this.updateState({
      visualStyle: null,
      bloomStyle: null,
      bloomRadius: clampNumber(radius, 0, 1),
    })
  }

  public setBloomThreshold(threshold: number): void {
    this.updateState({
      visualStyle: null,
      bloomStyle: null,
      bloomThreshold: clampNumber(threshold, 0, 1),
    })
  }

  public applyBloomStyle(style: PostProcessingBloomStyle): void {
    this.updateState({
      visualStyle: null,
      bloomStyle: style,
      bloomEnabled: true,
      ...getBloomStyleState(style),
    })
  }

  public applyOutlineStyle(style: PostProcessingOutlineStyle): void {
    this.updateState({
      visualStyle: null,
      outlineStyle: style,
      outlineEnabled: true,
    })
  }

  public setResolutionStrategy(strategy: PostProcessingResolutionStrategy): void {
    this.updateState({
      resolutionStrategy: strategy,
      resolutionScale:
        strategy === 'manual'
          ? this.stateValue.resolutionScale
          : getResolutionScaleForStrategy(strategy),
    })
  }

  public setResolutionScale(scale: number): void {
    this.updateState({
      resolutionStrategy: 'manual',
      resolutionScale: clampNumber(scale, 0.5, 1.5),
    })
  }

  public setToneMapping(toneMapping: PostProcessingToneMapping): void {
    this.updateState({
      visualStyle: null,
      outputStyle: null,
      toneMapping,
    })
  }

  public setToneMappingExposure(exposure: number): void {
    this.updateState({
      visualStyle: null,
      outputStyle: null,
      toneMappingExposure: clampNumber(exposure, 0, 5),
    })
  }

  public setOutputColorSpace(outputColorSpace: PostProcessingOutputColorSpace): void {
    this.updateState({
      visualStyle: null,
      outputStyle: null,
      outputColorSpace,
    })
  }

  public applyOutputStyle(style: PostProcessingOutputStyle): void {
    this.updateState({
      visualStyle: null,
      outputStyle: style,
      ...getOutputStyleState(style),
    })
  }

  public setOutlineEnabled(enabled: boolean): void {
    this.updateState({
      visualStyle: null,
      outlineEnabled: enabled,
    })
  }

  private handleResize = (width: number, height: number): void => {
    this.viewportWidth = width
    this.viewportHeight = height
    this.syncComposerResolution()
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
    const outlineStyle = getOutlineStyleConfig(this.stateValue.outlineStyle)
    outlinePass.visibleEdgeColor.copy(visibleColor)
    outlinePass.hiddenEdgeColor.copy(visibleColor).multiplyScalar(outlineStyle.hiddenColorScalar)
  }

  private updateState(patch: Partial<PostProcessingState>): void {
    this.stateValue = {
      ...this.stateValue,
      ...patch,
      preset: patch.preset ?? null,
      qualityProfile:
        patch.qualityProfile !== undefined
          ? patch.qualityProfile
          : patch.resolutionScale !== undefined || patch.resolutionStrategy !== undefined
            ? null
            : this.stateValue.qualityProfile,
    }
    this.syncResolvedResolutionScale()
    this.syncPassSettings()
  }

  private syncPassSettings(): void {
    this.syncRendererSettings()
    this.syncComposerResolution()
    this.syncComposerPassOrder()
    this.syncOutlineStyle()

    if (this.hoverOutlinePass) {
      this.hoverOutlinePass.enabled = false
    }

    if (this.selectionOutlinePass) {
      this.selectionOutlinePass.enabled = false
    }

    if (this.bloomPass) {
      this.bloomPass.enabled = this.stateValue.bloomEnabled
      this.bloomPass.strength = this.stateValue.bloomStrength
      this.bloomPass.radius = this.stateValue.bloomRadius
      this.bloomPass.threshold = this.stateValue.bloomThreshold
    }

    if (this.fxaaPass) {
      this.fxaaPass.enabled = this.stateValue.fxaaEnabled
    }
  }

  private syncRendererSettings(): void {
    const renderer = this.rendererManager.instance
    renderer.toneMapping = resolveToneMapping(this.stateValue.toneMapping)
    renderer.toneMappingExposure = this.stateValue.toneMappingExposure
    renderer.outputColorSpace = resolveOutputColorSpace(this.stateValue.outputColorSpace)
  }

  private syncComposerResolution(): void {
    this.syncResolvedResolutionScale()

    if (!this.composer) {
      return
    }

    const pixelRatio = this.rendererManager.instance.getPixelRatio()
    const scaledPixelRatio = pixelRatio * this.stateValue.effectiveResolutionScale
    this.composer.setPixelRatio(scaledPixelRatio)
    this.composer.setSize(this.viewportWidth, this.viewportHeight)
    this.fxaaPass?.setSize(
      this.viewportWidth * scaledPixelRatio,
      this.viewportHeight * scaledPixelRatio
    )
  }

  private syncComposerPassOrder(): void {
    if (
      !this.composer ||
      !this.renderPass ||
      !this.hoverOutlinePass ||
      !this.selectionOutlinePass ||
      !this.bloomPass ||
      !this.fxaaPass
    ) {
      return
    }

    const orderedPasses =
      this.stateValue.passOrder === 'bloom-before-outline'
        ? [
            this.renderPass,
            this.bloomPass,
            this.hoverOutlinePass,
            this.selectionOutlinePass,
            this.fxaaPass,
          ]
        : [
            this.renderPass,
            this.hoverOutlinePass,
            this.selectionOutlinePass,
            this.bloomPass,
            this.fxaaPass,
          ]

    this.composer.passes = orderedPasses
  }

  private syncOutlineStyle(): void {
    const outlineStyle = getOutlineStyleConfig(this.stateValue.outlineStyle)

    if (this.hoverOutlinePass) {
      this.hoverOutlinePass.edgeStrength = outlineStyle.hoverEdgeStrength
    }

    if (this.selectionOutlinePass) {
      this.selectionOutlinePass.edgeStrength = outlineStyle.selectionEdgeStrength
    }
  }

  private syncResolvedResolutionScale(): void {
    const effectiveResolutionScale = resolveEffectiveResolutionScale(
      this.stateValue.resolutionStrategy,
      this.stateValue.resolutionScale,
      this.rendererManager.instance.getPixelRatio(),
      this.viewportWidth,
      this.viewportHeight
    )

    if (this.stateValue.effectiveResolutionScale === effectiveResolutionScale) {
      return
    }

    this.stateValue = {
      ...this.stateValue,
      effectiveResolutionScale,
    }
  }
}

function getPostProcessingPresetState(
  preset: PostProcessingPreset
): Omit<PostProcessingState, 'preset' | 'effectiveResolutionScale'> {
  switch (preset) {
    case 'performance':
      return {
        enabled: true,
        visualStyle: 'technical',
        qualityProfile: 'performance',
        passOrder: 'outline-before-bloom',
        resolutionStrategy: 'auto-performance',
        resolutionScale: 0.75,
        bloomStyle: null,
        outlineStyle: null,
        outputStyle: 'neutral',
        antiAliasingStyle: 'balanced',
        toneMapping: 'none',
        toneMappingExposure: 1,
        outputColorSpace: 'srgb',
        outlineEnabled: false,
        bloomEnabled: false,
        fxaaEnabled: true,
        bloomStrength: 0.8,
        bloomRadius: 0.2,
        bloomThreshold: 0.85,
      }
    case 'clarity':
      return {
        enabled: true,
        visualStyle: 'balanced',
        qualityProfile: 'balanced',
        passOrder: 'outline-before-bloom',
        resolutionStrategy: 'auto-balanced',
        resolutionScale: 1,
        bloomStyle: null,
        outlineStyle: 'balanced',
        outputStyle: 'vivid',
        antiAliasingStyle: 'refined',
        toneMapping: 'linear',
        toneMappingExposure: 1,
        outputColorSpace: 'srgb',
        outlineEnabled: true,
        bloomEnabled: false,
        fxaaEnabled: true,
        bloomStrength: 0.8,
        bloomRadius: 0.2,
        bloomThreshold: 0.85,
      }
    case 'cinematic':
    default:
      return {
        enabled: true,
        visualStyle: 'cinematic',
        qualityProfile: 'quality',
        passOrder: 'bloom-before-outline',
        resolutionStrategy: 'auto-quality',
        resolutionScale: 1.25,
        bloomStyle: 'dramatic',
        outlineStyle: 'bold',
        outputStyle: 'filmic',
        antiAliasingStyle: 'refined',
        toneMapping: 'aces',
        toneMappingExposure: 1.1,
        outputColorSpace: 'srgb',
        outlineEnabled: true,
        bloomEnabled: true,
        fxaaEnabled: true,
        bloomStrength: 1.15,
        bloomRadius: 0.28,
        bloomThreshold: 0.72,
      }
  }
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min
  }

  return Math.min(max, Math.max(min, value))
}

function resolveToneMapping(toneMapping: PostProcessingToneMapping): ToneMapping {
  switch (toneMapping) {
    case 'linear':
      return LinearToneMapping
    case 'aces':
      return ACESFilmicToneMapping
    case 'none':
    default:
      return NoToneMapping
  }
}

function resolveOutputColorSpace(
  outputColorSpace: PostProcessingOutputColorSpace
) {
  switch (outputColorSpace) {
    case 'linear-srgb':
      return LinearSRGBColorSpace
    case 'srgb':
    default:
      return SRGBColorSpace
  }
}

function getResolutionScaleForQualityProfile(
  profile: PostProcessingQualityProfile
): number {
  switch (profile) {
    case 'performance':
      return 0.75
    case 'quality':
      return 1.25
    case 'balanced':
    default:
      return 1
  }
}

function getResolutionStrategyForQualityProfile(
  profile: PostProcessingQualityProfile
): PostProcessingResolutionStrategy {
  switch (profile) {
    case 'performance':
      return 'auto-performance'
    case 'quality':
      return 'auto-quality'
    case 'balanced':
    default:
      return 'auto-balanced'
  }
}

function getBloomStyleState(
  style: PostProcessingBloomStyle
): Pick<PostProcessingState, 'bloomStrength' | 'bloomRadius' | 'bloomThreshold'> {
  switch (style) {
    case 'subtle':
      return {
        bloomStrength: 0.45,
        bloomRadius: 0.12,
        bloomThreshold: 0.92,
      }
    case 'dramatic':
      return {
        bloomStrength: 1.2,
        bloomRadius: 0.3,
        bloomThreshold: 0.68,
      }
    case 'balanced':
    default:
      return {
        bloomStrength: 0.8,
        bloomRadius: 0.2,
        bloomThreshold: 0.85,
      }
  }
}

function getOutlineStyleConfig(
  style: PostProcessingOutlineStyle | null
): {
  hoverEdgeStrength: number
  selectionEdgeStrength: number
  hiddenColorScalar: number
} {
  switch (style) {
    case 'soft':
      return {
        hoverEdgeStrength: 2.5,
        selectionEdgeStrength: 4,
        hiddenColorScalar: 0.22,
      }
    case 'bold':
      return {
        hoverEdgeStrength: 6,
        selectionEdgeStrength: 8,
        hiddenColorScalar: 0.48,
      }
    case 'balanced':
    default:
      return {
        hoverEdgeStrength: 4,
        selectionEdgeStrength: 6,
        hiddenColorScalar: 0.35,
      }
  }
}

function getOutputStyleState(
  style: PostProcessingOutputStyle
): Pick<PostProcessingState, 'toneMapping' | 'toneMappingExposure' | 'outputColorSpace'> {
  switch (style) {
    case 'vivid':
      return {
        toneMapping: 'linear',
        toneMappingExposure: 1.15,
        outputColorSpace: 'srgb',
      }
    case 'filmic':
      return {
        toneMapping: 'aces',
        toneMappingExposure: 1.1,
        outputColorSpace: 'srgb',
      }
    case 'neutral':
    default:
      return {
        toneMapping: 'none',
        toneMappingExposure: 1,
        outputColorSpace: 'srgb',
      }
  }
}

function getAntiAliasingStyleState(
  style: PostProcessingAntiAliasingStyle
): Pick<PostProcessingState, 'fxaaEnabled'> {
  switch (style) {
    case 'disabled':
      return {
        fxaaEnabled: false,
      }
    case 'refined':
    case 'balanced':
    default:
      return {
        fxaaEnabled: true,
      }
  }
}

function getVisualStyleState(
  style: PostProcessingVisualStyle
): Pick<
  PostProcessingState,
  | 'passOrder'
  | 'bloomStyle'
  | 'outlineStyle'
  | 'outputStyle'
  | 'antiAliasingStyle'
  | 'outlineEnabled'
  | 'bloomEnabled'
  | 'fxaaEnabled'
  | 'bloomStrength'
  | 'bloomRadius'
  | 'bloomThreshold'
  | 'toneMapping'
  | 'toneMappingExposure'
  | 'outputColorSpace'
> {
  switch (style) {
    case 'technical':
      return {
        passOrder: 'outline-before-bloom',
        bloomStyle: null,
        outlineStyle: 'balanced',
        outputStyle: 'neutral',
        antiAliasingStyle: 'balanced',
        outlineEnabled: true,
        bloomEnabled: false,
        ...getAntiAliasingStyleState('balanced'),
        ...getBloomStyleState('balanced'),
        ...getOutputStyleState('neutral'),
      }
    case 'cinematic':
      return {
        passOrder: 'bloom-before-outline',
        bloomStyle: 'dramatic',
        outlineStyle: 'bold',
        outputStyle: 'filmic',
        antiAliasingStyle: 'refined',
        outlineEnabled: true,
        bloomEnabled: true,
        ...getAntiAliasingStyleState('refined'),
        ...getBloomStyleState('dramatic'),
        ...getOutputStyleState('filmic'),
      }
    case 'balanced':
    default:
      return {
        passOrder: 'outline-before-bloom',
        bloomStyle: 'subtle',
        outlineStyle: 'balanced',
        outputStyle: 'vivid',
        antiAliasingStyle: 'balanced',
        outlineEnabled: true,
        bloomEnabled: true,
        ...getAntiAliasingStyleState('balanced'),
        ...getBloomStyleState('subtle'),
        ...getOutputStyleState('vivid'),
      }
  }
}

function getResolutionScaleForStrategy(
  strategy: PostProcessingResolutionStrategy
): number {
  switch (strategy) {
    case 'auto-performance':
      return 0.75
    case 'auto-quality':
      return 1.25
    case 'auto-balanced':
    case 'manual':
    default:
      return 1
  }
}

function resolveEffectiveResolutionScale(
  strategy: PostProcessingResolutionStrategy,
  resolutionScale: number,
  pixelRatio: number,
  viewportWidth: number,
  viewportHeight: number
): number {
  if (strategy === 'manual') {
    return clampNumber(resolutionScale, 0.5, 1.5)
  }

  const baseScale = getResolutionScaleForStrategy(strategy)
  const safePixelRatio = Number.isFinite(pixelRatio) && pixelRatio > 0 ? pixelRatio : 1
  const safeViewportWidth = Math.max(1, viewportWidth)
  const safeViewportHeight = Math.max(1, viewportHeight)
  const normalizedLoad =
    (safeViewportWidth * safeViewportHeight * safePixelRatio * safePixelRatio) /
    (1920 * 1080)

  let loadFactor = 1

  if (normalizedLoad >= 3) {
    loadFactor = 0.7
  } else if (normalizedLoad >= 2) {
    loadFactor = 0.8
  } else if (normalizedLoad >= 1.25) {
    loadFactor = 0.9
  }

  return clampNumber(baseScale * loadFactor, 0.5, 1.5)
}
