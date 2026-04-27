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
  type WebGLRenderer,
} from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js'
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import type {
  DiagnosticDegradationRecord,
  DiagnosticRecord,
} from '../diagnostics/types'
import type { EventBus } from '../events/EventBus'
import type { HighlightState } from '../highlight/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { NativeRendererInstance } from '../render/interfaces'
import type { RendererManager } from '../render/RendererManager'
import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'
import type { ObjectManager } from '../scene/ObjectManager'
import type {
  PostProcessingAntiAliasingStyle,
  PostProcessingBloomStyle,
  PostProcessingOutlineScope,
  PostProcessingOutlineStyle,
  PostProcessingOverrideKey,
  PostProcessingOutputColorSpace,
  PostProcessingOutputStyle,
  PostProcessingPassOrder,
  PostProcessingPreset,
  PostProcessingQualityProfile,
  PostProcessingResolutionStrategy,
  PostProcessingSemanticBase,
  PostProcessingState,
  PostProcessingToneMapping,
  PostProcessingVisualStyle,
  PostProcessingViewMode,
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

interface DiagnosticsRecorder {
  recordEvent(record: Omit<DiagnosticRecord, 'timestamp'>): void
  recordDegradation(record: Omit<DiagnosticDegradationRecord, 'timestamp'>): void
}

interface PostProcessingManagerOptions {
  featureEnabled?: boolean
  diagnosticsRecorder?: DiagnosticsRecorder
  createComposer?: (renderer: WebGLRenderer) => EffectComposerLike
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

type PostProcessingBaseSnapshot = Omit<PostProcessingState, 'semanticBase' | 'overrideKeys' | 'support'>

/**
 * 统一维护基础后处理管线。
 * 当前阶段先接入 composer、RenderPass、Bloom 与 FXAA。
 */
export class PostProcessingManager implements LifecycleParticipant {
  private stateValue: PostProcessingState = createDefaultPostProcessingState()
  private semanticBaseSnapshot: PostProcessingBaseSnapshot | null = null
  private preferredQualityProfile: PostProcessingQualityProfile | null = null
  private preferredBloomStyle: PostProcessingBloomStyle | null = null
  private preferredOutputStyle: PostProcessingOutputStyle | null = null
  private preferredAntiAliasingStyle: PostProcessingAntiAliasingStyle | null = null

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
  private readonly diagnosticsRecorder: DiagnosticsRecorder | null
  private readonly featureEnabled
  private lastDegradationSignature: string | null = null

  constructor(
    private readonly eventBus: EventBus,
    private readonly rendererManager: RendererManager,
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    private readonly objectManager: ObjectManager,
    private readonly getHighlightState: () => Readonly<HighlightState>,
    options: PostProcessingManagerOptions = {}
  ) {
    this.featureEnabled = options.featureEnabled ?? true
    this.diagnosticsRecorder = options.diagnosticsRecorder ?? null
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
    return {
      ...this.stateValue,
      support: { ...this.stateValue.support },
      semanticBase: { ...this.stateValue.semanticBase },
      overrideKeys: [...this.stateValue.overrideKeys],
    }
  }

  public init(): void {
    if (!this.featureEnabled) {
      this.composer = null
      this.renderPass = null
      this.hoverOutlinePass = null
      this.selectionOutlinePass = null
      this.bloomPass = null
      this.fxaaPass = null
      this.stateValue = this.enforceRuntimeSupport(this.stateValue)
      this.syncPassSettings()
      this.recordSupportDegradation(this.stateValue.support)
      return
    }

    const renderer = this.resolveWebGLRenderer()
    this.eventBus.on('resize', this.handleResize)

    if (!renderer) {
      this.composer = null
      this.renderPass = null
      this.hoverOutlinePass = null
      this.selectionOutlinePass = null
      this.bloomPass = null
      this.fxaaPass = null
      this.stateValue = this.enforceRuntimeSupport(this.stateValue)
      this.syncPassSettings()
      this.recordSupportDegradation(this.stateValue.support)
      return
    }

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
    }, ['enabled'])
  }

  public applyPreset(preset: PostProcessingPreset): void {
    this.setSemanticBaseState(
      {
        kind: 'preset',
        label: preset,
      },
      {
        ...getPostProcessingPresetState(preset),
        effectiveResolutionScale: this.stateValue.effectiveResolutionScale,
        preset,
      }
    )
  }

  public applyQualityProfile(profile: PostProcessingQualityProfile): void {
    this.preferredQualityProfile = profile
    this.updateState({
      viewMode: null,
      qualityProfile: profile,
      resolutionStrategy: getResolutionStrategyForQualityProfile(profile),
      resolutionScale: getResolutionScaleForQualityProfile(profile),
    }, ['quality-profile'])
  }

  public applyViewMode(mode: PostProcessingViewMode): void {
    this.setSemanticBaseState(
      {
        kind: 'view-mode',
        label: mode,
      },
      {
        ...getViewModeState(mode),
      }
    )
  }

  public applyVisualStyle(style: PostProcessingVisualStyle): void {
    this.setSemanticBaseState(
      {
        kind: 'visual-style',
        label: style,
      },
      {
        viewMode: null,
        visualStyle: style,
        ...getVisualStyleState(style),
      }
    )
  }

  public applyAntiAliasingStyle(style: PostProcessingAntiAliasingStyle): void {
    this.preferredAntiAliasingStyle = style
    this.updateState({
      viewMode: null,
      visualStyle: null,
      antiAliasingStyle: style,
      ...getAntiAliasingStyleState(style),
    }, ['anti-aliasing-style'])
  }

  public setPassOrder(passOrder: PostProcessingPassOrder): void {
    this.updateState({
      viewMode: null,
      visualStyle: null,
      passOrder,
    }, ['pass-order'])
  }

  public setBloomEnabled(enabled: boolean): void {
    this.updateState({
      viewMode: null,
      visualStyle: null,
      bloomEnabled: enabled,
    }, ['bloom-enabled'])
  }

  public setFxaaEnabled(enabled: boolean): void {
    this.updateState({
      viewMode: null,
      visualStyle: null,
      antiAliasingStyle: null,
      fxaaEnabled: enabled,
    }, ['fxaa-enabled'])
  }

  public setBloomStrength(strength: number): void {
    this.updateState({
      viewMode: null,
      visualStyle: null,
      bloomStyle: null,
      bloomStrength: clampNumber(strength, 0, 3),
    }, ['bloom-strength'])
  }

  public setBloomRadius(radius: number): void {
    this.updateState({
      viewMode: null,
      visualStyle: null,
      bloomStyle: null,
      bloomRadius: clampNumber(radius, 0, 1),
    }, ['bloom-radius'])
  }

  public setBloomThreshold(threshold: number): void {
    this.updateState({
      viewMode: null,
      visualStyle: null,
      bloomStyle: null,
      bloomThreshold: clampNumber(threshold, 0, 1),
    }, ['bloom-threshold'])
  }

  public applyBloomStyle(style: PostProcessingBloomStyle): void {
    this.preferredBloomStyle = style
    this.updateState({
      viewMode: null,
      visualStyle: null,
      bloomStyle: style,
      bloomEnabled: true,
      ...getBloomStyleState(style),
    }, ['bloom-style'])
  }

  public applyOutlineStyle(style: PostProcessingOutlineStyle): void {
    this.updateState({
      viewMode: null,
      visualStyle: null,
      outlineStyle: style,
      outlineEnabled: true,
    }, ['outline-style'])
  }

  public setOutlineScope(scope: PostProcessingOutlineScope): void {
    this.updateState({
      viewMode: null,
      visualStyle: null,
      outlineScope: scope,
    }, ['outline-scope'])
  }

  public setResolutionStrategy(strategy: PostProcessingResolutionStrategy): void {
    this.updateState({
      viewMode: null,
      resolutionStrategy: strategy,
      resolutionScale:
        strategy === 'manual'
          ? this.stateValue.resolutionScale
          : getResolutionScaleForStrategy(strategy),
    }, ['resolution-strategy'])
  }

  public setResolutionScale(scale: number): void {
    this.updateState({
      viewMode: null,
      resolutionStrategy: 'manual',
      resolutionScale: clampNumber(scale, 0.5, 1.5),
    }, ['resolution-scale'])
  }

  public setToneMapping(toneMapping: PostProcessingToneMapping): void {
    this.updateState({
      viewMode: null,
      visualStyle: null,
      outputStyle: null,
      toneMapping,
    }, ['tone-mapping'])
  }

  public setToneMappingExposure(exposure: number): void {
    this.updateState({
      viewMode: null,
      visualStyle: null,
      outputStyle: null,
      toneMappingExposure: clampNumber(exposure, 0, 5),
    }, ['tone-mapping-exposure'])
  }

  public setOutputColorSpace(outputColorSpace: PostProcessingOutputColorSpace): void {
    this.updateState({
      viewMode: null,
      visualStyle: null,
      outputStyle: null,
      outputColorSpace,
    }, ['output-color-space'])
  }

  public applyOutputStyle(style: PostProcessingOutputStyle): void {
    this.preferredOutputStyle = style
    this.updateState({
      viewMode: null,
      visualStyle: null,
      outputStyle: style,
      ...getOutputStyleState(style),
    }, ['output-style'])
  }

  public setOutlineEnabled(enabled: boolean): void {
    this.updateState({
      viewMode: null,
      visualStyle: null,
      outlineEnabled: enabled,
    }, ['outline-enabled'])
  }

  public restoreBaseSemantic(): void {
    switch (this.stateValue.semanticBase.kind) {
      case 'preset':
        this.applyPreset(this.stateValue.semanticBase.label)
        return
      case 'view-mode':
        this.applyViewMode(this.stateValue.semanticBase.label)
        return
      case 'visual-style':
        this.applyVisualStyle(this.stateValue.semanticBase.label)
        return
      case 'manual':
      default:
        return
    }
  }

  private recordSupportDegradation(support: RenderFeatureSupportState): void {
    this.recordDegradationWithPhase('init', 'initialization', support)
  }

  private recordRuntimeSupportDegradation(
    action: string,
    support: RenderFeatureSupportState,
    context?: Record<string, unknown>
  ): void {
    this.recordDegradationWithPhase('runtime', action, support, context)
  }

  private recordDegradationWithPhase(
    phase: 'init' | 'runtime',
    action: string,
    support: RenderFeatureSupportState,
    context?: Record<string, unknown>
  ): void {
    if (!this.diagnosticsRecorder || support.mode === 'native' || !support.reason) {
      return
    }

    const kind: DiagnosticDegradationRecord['kind'] = !this.featureEnabled
      ? 'feature-disabled'
      : support.mode === 'degraded'
        ? 'degraded'
        : 'unsupported'
    const signature = `${phase}:${action}:${kind}:${support.activeBackend}:${support.reason}:${JSON.stringify(context ?? {})}`

    if (this.lastDegradationSignature === signature) {
      return
    }

    this.lastDegradationSignature = signature
    const event =
      kind === 'feature-disabled'
        ? 'postprocessingFeatureDisabled'
        : kind === 'degraded'
          ? 'postprocessingCapabilityDegraded'
          : 'postprocessingCapabilityUnavailable'

    this.diagnosticsRecorder.recordEvent({
      level: 'info',
      module: 'PostProcessingManager',
      event,
      message: support.reason,
      phase,
      context: {
        action,
        backend: support.activeBackend,
        supportMode: support.mode,
        ...context,
      },
    })
    this.diagnosticsRecorder.recordDegradation({
      module: 'PostProcessingManager',
      target: 'postprocessing',
      kind,
      backend: support.activeBackend,
      reason: support.reason,
      phase,
      context: {
        action,
        backend: support.activeBackend,
        supportMode: support.mode,
        ...context,
      },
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
      isHoverOutlineScopeEnabled(this.stateValue.outlineScope) &&
        this.stateValue.outlineEnabled &&
        highlightState.hoverEnabled,
      highlightState.hoveredObjectId,
      highlightState.hoverColor
    )
    this.syncOutlinePass(
      this.selectionOutlinePass,
      isSelectionOutlineScopeEnabled(this.stateValue.outlineScope) &&
        this.stateValue.outlineEnabled &&
        highlightState.selectionEnabled,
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

  private updateState(
    patch: Partial<PostProcessingState>,
    overrideKeys: PostProcessingOverrideKey[] = [],
    action = 'state-update'
  ): void {
    const support = createPostProcessingSupportState(
      this.getActiveBackendState(),
      this.featureEnabled
    )

    if (!this.featureEnabled) {
      this.recordRuntimeSupportDegradation(action, support, {
        overrideKeys,
      })
      this.stateValue = this.enforceRuntimeSupport(this.stateValue)
      this.syncResolvedResolutionScale()
      this.syncPassSettings()
      return
    }

    const nextState = {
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
    const enforcedNextState = this.enforceRuntimeSupport(nextState)
    const limitedFields = getRuntimeLimitedPostProcessingFields(nextState, enforcedNextState)

    if (support.mode !== 'native' && limitedFields.length > 0) {
      this.recordRuntimeSupportDegradation(action, support, {
        limitedFields,
        overrideKeys,
      })
    }
    this.stateValue = this.normalizeSemanticState(enforcedNextState, overrideKeys)
    this.syncResolvedResolutionScale()
    this.syncPassSettings()
  }

  private setSemanticBaseState(
    semanticBase: PostProcessingSemanticBase,
    patch: Partial<PostProcessingState>,
    action = 'semantic-base-update'
  ): void {
    const support = createPostProcessingSupportState(
      this.getActiveBackendState(),
      this.featureEnabled
    )

    if (!this.featureEnabled) {
      this.recordRuntimeSupportDegradation(action, support, {
        semanticBaseKind: semanticBase.kind,
        semanticBaseLabel: semanticBase.label,
      })
      this.stateValue = this.enforceRuntimeSupport(this.stateValue)
      this.syncResolvedResolutionScale()
      this.syncPassSettings()
      return
    }

    const nextState = {
      ...this.stateValue,
      ...patch,
      semanticBase,
      overrideKeys: [],
    }
    const enforcedNextState = this.enforceRuntimeSupport(nextState)
    const limitedFields = getRuntimeLimitedPostProcessingFields(nextState, enforcedNextState)

    if (support.mode !== 'native' && limitedFields.length > 0) {
      this.recordRuntimeSupportDegradation(action, support, {
        limitedFields,
        semanticBaseKind: semanticBase.kind,
        semanticBaseLabel: semanticBase.label,
      })
    }
    this.semanticBaseSnapshot =
      enforcedNextState.semanticBase.kind === 'manual' ? null : toBaseSnapshot(enforcedNextState)
    this.preferredQualityProfile = enforcedNextState.qualityProfile
    this.preferredBloomStyle = enforcedNextState.bloomStyle
    this.preferredOutputStyle = enforcedNextState.outputStyle
    this.preferredAntiAliasingStyle = enforcedNextState.antiAliasingStyle
    this.stateValue = this.normalizeSemanticState(enforcedNextState, [])
    this.syncResolvedResolutionScale()
    this.syncPassSettings()
  }

  private enforceRuntimeSupport(state: PostProcessingState): PostProcessingState {
    const support = createPostProcessingSupportState(this.getActiveBackendState(), this.featureEnabled)

    if (support.mode === 'native') {
      return {
        ...state,
        support,
      }
    }

    if (support.mode === 'degraded') {
      return {
        ...state,
        support,
        passOrder: 'outline-before-bloom',
        bloomStyle: null,
        outlineStyle: null,
        outlineScope: 'all',
        antiAliasingStyle: null,
        outlineEnabled: false,
        bloomEnabled: false,
        fxaaEnabled: false,
      }
    }

    return {
      ...createDefaultPostProcessingState(),
      support,
    }
  }

  private normalizeSemanticState(
    state: PostProcessingState,
    overrideKeys: PostProcessingOverrideKey[]
  ): PostProcessingState {
    const mergedOverrideKeys = this.mergeOverrideKeys(state.overrideKeys, overrideKeys)
    const activeOverrideKeys = this.filterActiveOverrideKeys(state, mergedOverrideKeys)

    return {
      ...state,
      ...this.getSemanticLabelPatch(state.semanticBase, activeOverrideKeys),
      ...this.getStableSemanticLabelPatch(state),
      overrideKeys: activeOverrideKeys,
    }
  }

  private mergeOverrideKeys(
    existingOverrideKeys: PostProcessingOverrideKey[],
    overrideKeys: PostProcessingOverrideKey[]
  ): PostProcessingOverrideKey[] {
    if (overrideKeys.length === 0) {
      return [...existingOverrideKeys]
    }

    const mergedOverrideKeys = [...existingOverrideKeys]
    overrideKeys.forEach((overrideKey) => {
      if (!mergedOverrideKeys.includes(overrideKey)) {
        mergedOverrideKeys.push(overrideKey)
      }
    })
    return mergedOverrideKeys
  }

  private filterActiveOverrideKeys(
    state: PostProcessingState,
    overrideKeys: PostProcessingOverrideKey[]
  ): PostProcessingOverrideKey[] {
    if (state.semanticBase.kind === 'manual' || !this.semanticBaseSnapshot) {
      return []
    }

    const semanticBaseSnapshot = this.semanticBaseSnapshot
    return overrideKeys.filter((overrideKey) =>
      isOverrideKeyActive(overrideKey, toBaseSnapshot(state), semanticBaseSnapshot)
    )
  }

  private getSemanticLabelPatch(
    semanticBase: PostProcessingSemanticBase,
    overrideKeys: PostProcessingOverrideKey[]
  ): Pick<PostProcessingState, 'preset' | 'viewMode' | 'visualStyle'> {
    if (overrideKeys.length > 0) {
      return {
        preset: null,
        viewMode: null,
        visualStyle: null,
      }
    }

    switch (semanticBase.kind) {
      case 'preset':
        return {
          preset: semanticBase.label,
          viewMode: null,
          visualStyle: getPostProcessingPresetState(semanticBase.label).visualStyle,
        }
      case 'view-mode':
        return {
          preset: null,
          viewMode: semanticBase.label,
          visualStyle: null,
        }
      case 'visual-style':
        return {
          preset: null,
          viewMode: null,
          visualStyle: semanticBase.label,
        }
      case 'manual':
      default:
        return {
          preset: null,
          viewMode: null,
          visualStyle: null,
        }
    }
  }

  private getStableSemanticLabelPatch(
    state: PostProcessingState
  ): Pick<
    PostProcessingState,
    | 'viewMode'
    | 'qualityProfile'
    | 'bloomStyle'
    | 'outputStyle'
    | 'antiAliasingStyle'
    | 'visualStyle'
  > {
    return {
      viewMode: resolveDerivedViewMode(state),
      qualityProfile: resolvePreferredQualityProfile(state, this.preferredQualityProfile),
      bloomStyle: resolvePreferredBloomStyle(state, this.preferredBloomStyle),
      outputStyle: resolvePreferredOutputStyle(state, this.preferredOutputStyle),
      antiAliasingStyle: resolvePreferredAntiAliasingStyle(
        state,
        this.preferredAntiAliasingStyle
      ),
      visualStyle: resolveDerivedVisualStyle(state),
    }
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

  private getActiveBackendState(): RenderBackendState {
    try {
      const backendKind = (this.rendererManager as RendererManager & {
        backendKind?: RenderBackendState
      }).backendKind

      if (backendKind) {
        return backendKind
      }
    } catch {
      // Ignore unresolved backend getters in tests and fall back to instance-based inference.
    }

    const nativeRenderer = this.resolveNativeRenderer()
    if (nativeRenderer) {
      const constructorName = nativeRenderer.constructor?.name
      if (constructorName === 'WebGPURenderer') {
        return 'webgpu'
      }

      return 'webgl'
    }

    return (this.rendererManager as RendererManager & {
      instance?: WebGLRenderer
    }).instance
      ? 'webgl'
      : 'unknown'
  }

  private resolveNativeRenderer(): NativeRendererInstance | null {
    try {
      const nativeInstance = (this.rendererManager as RendererManager & {
        nativeInstance?: NativeRendererInstance
      }).nativeInstance

      if (nativeInstance) {
        return nativeInstance
      }
    } catch {
      // Ignore unresolved native renderer getters in tests and fall back to instance-based inference.
    }

    return (this.rendererManager as RendererManager & {
      instance?: NativeRendererInstance
    }).instance ?? null
  }

  private resolveWebGLRenderer(): WebGLRenderer | null {
    if (this.getActiveBackendState() !== 'webgl') {
      return null
    }

    if (typeof this.rendererManager.getWebGLRenderer === 'function') {
      return this.rendererManager.getWebGLRenderer()
    }

    return (this.rendererManager as RendererManager & {
      instance?: WebGLRenderer
    }).instance ?? null
  }

  private syncRendererSettings(): void {
    const renderer = this.resolveNativeRenderer()

    if (!renderer) {
      return
    }

    renderer.toneMapping = resolveToneMapping(this.stateValue.toneMapping)
    renderer.toneMappingExposure = this.stateValue.toneMappingExposure
    renderer.outputColorSpace = resolveOutputColorSpace(this.stateValue.outputColorSpace)
  }

  private syncComposerResolution(): void {
    this.syncResolvedResolutionScale()

    if (!this.composer) {
      return
    }

    const renderer = this.resolveWebGLRenderer()

    if (!renderer) {
      return
    }

    const pixelRatio = renderer.getPixelRatio()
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
      this.resolveNativeRenderer()?.getPixelRatio() ?? 1,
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

function createPostProcessingSupportState(
  activeBackend: RenderBackendState,
  featureEnabled = true
): RenderFeatureSupportState {
  if (!featureEnabled) {
    return {
      activeBackend,
      mode: 'unsupported',
      reason: 'PostProcessingManager is disabled by config.features.postprocessing.enabled.',
    }
  }

  if (activeBackend === 'webgl') {
    return {
      activeBackend,
      mode: 'native',
      reason: null,
    }
  }

  if (activeBackend === 'webgpu') {
    return {
      activeBackend,
      mode: 'degraded',
      reason:
        'PostProcessingManager currently supports only output controls and resolution state on the WebGPU backend; composer-based bloom, outline and FXAA passes remain disabled.',
    }
  }

  return {
    activeBackend,
    mode: 'unsupported',
    reason:
      'PostProcessingManager is running before a renderer backend is fully resolved, so it falls back to the raw renderer.',
  }
}

function createDefaultPostProcessingState(): PostProcessingState {
  return {
    enabled: false,
    support: createPostProcessingSupportState('unknown'),
    preset: null,
    viewMode: null,
    visualStyle: null,
    qualityProfile: null,
    passOrder: 'outline-before-bloom',
    resolutionStrategy: 'manual',
    resolutionScale: 1,
    effectiveResolutionScale: 1,
    bloomStyle: null,
    outlineStyle: null,
    outlineScope: 'all',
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
    semanticBase: {
      kind: 'manual',
      label: null,
    },
    overrideKeys: [],
  }
}

function getRuntimeLimitedPostProcessingFields(
  requestedState: PostProcessingState,
  resolvedState: PostProcessingState
): string[] {
  const limitedFields: Array<keyof PostProcessingState> =
    resolvedState.support.mode === 'unsupported'
      ? [
          'enabled',
          'preset',
          'viewMode',
          'visualStyle',
          'qualityProfile',
          'passOrder',
          'resolutionStrategy',
          'resolutionScale',
          'effectiveResolutionScale',
          'bloomStyle',
          'outlineStyle',
          'outlineScope',
          'outputStyle',
          'antiAliasingStyle',
          'toneMapping',
          'toneMappingExposure',
          'outputColorSpace',
          'outlineEnabled',
          'bloomEnabled',
          'fxaaEnabled',
          'bloomStrength',
          'bloomRadius',
          'bloomThreshold',
        ]
      : [
          'enabled',
          'passOrder',
          'bloomStyle',
          'outlineStyle',
          'outlineScope',
          'antiAliasingStyle',
          'outlineEnabled',
          'bloomEnabled',
          'fxaaEnabled',
        ]

  return limitedFields.filter((field) => requestedState[field] !== resolvedState[field])
}

function getPostProcessingPresetState(
  preset: PostProcessingPreset
): Omit<
  PostProcessingState,
  'preset' | 'effectiveResolutionScale' | 'semanticBase' | 'overrideKeys' | 'support'
> {
  switch (preset) {
    case 'performance':
      return {
        enabled: true,
        viewMode: null,
        visualStyle: 'technical',
        qualityProfile: 'performance',
        passOrder: 'outline-before-bloom',
        resolutionStrategy: 'auto-performance',
        resolutionScale: 0.75,
        bloomStyle: null,
        outlineStyle: null,
        outlineScope: 'all',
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
        viewMode: null,
        visualStyle: 'balanced',
        qualityProfile: 'balanced',
        passOrder: 'outline-before-bloom',
        resolutionStrategy: 'auto-balanced',
        resolutionScale: 1,
        bloomStyle: null,
        outlineStyle: 'balanced',
        outlineScope: 'all',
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
        viewMode: null,
        visualStyle: 'cinematic',
        qualityProfile: 'quality',
        passOrder: 'bloom-before-outline',
        resolutionStrategy: 'auto-quality',
        resolutionScale: 1.25,
        bloomStyle: 'dramatic',
        outlineStyle: 'bold',
        outlineScope: 'all',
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

function toBaseSnapshot(state: PostProcessingState): PostProcessingBaseSnapshot {
  const { semanticBase: _semanticBase, overrideKeys: _overrideKeys, ...baseSnapshot } = state
  return baseSnapshot
}

function isOverrideKeyActive(
  overrideKey: PostProcessingOverrideKey,
  currentState: PostProcessingBaseSnapshot,
  baseState: PostProcessingBaseSnapshot
): boolean {
  switch (overrideKey) {
    case 'enabled':
      return currentState.enabled !== baseState.enabled
    case 'quality-profile':
      return (
        currentState.resolutionStrategy !== baseState.resolutionStrategy ||
        currentState.resolutionScale !== baseState.resolutionScale
      )
    case 'pass-order':
      return currentState.passOrder !== baseState.passOrder
    case 'bloom-style':
      return (
        currentState.bloomEnabled !== baseState.bloomEnabled ||
        currentState.bloomStrength !== baseState.bloomStrength ||
        currentState.bloomRadius !== baseState.bloomRadius ||
        currentState.bloomThreshold !== baseState.bloomThreshold
      )
    case 'outline-style':
      return (
        currentState.outlineStyle !== baseState.outlineStyle ||
        currentState.outlineEnabled !== baseState.outlineEnabled
      )
    case 'outline-scope':
      return currentState.outlineScope !== baseState.outlineScope
    case 'output-style':
      return (
        currentState.toneMapping !== baseState.toneMapping ||
        currentState.toneMappingExposure !== baseState.toneMappingExposure ||
        currentState.outputColorSpace !== baseState.outputColorSpace
      )
    case 'anti-aliasing-style':
      return (
        currentState.fxaaEnabled !== baseState.fxaaEnabled
      )
    case 'resolution-strategy':
    case 'resolution-scale':
      return (
        currentState.resolutionStrategy !== baseState.resolutionStrategy ||
        currentState.resolutionScale !== baseState.resolutionScale
      )
    case 'tone-mapping':
      return currentState.toneMapping !== baseState.toneMapping
    case 'tone-mapping-exposure':
      return currentState.toneMappingExposure !== baseState.toneMappingExposure
    case 'output-color-space':
      return currentState.outputColorSpace !== baseState.outputColorSpace
    case 'outline-enabled':
      return currentState.outlineEnabled !== baseState.outlineEnabled
    case 'bloom-enabled':
      return currentState.bloomEnabled !== baseState.bloomEnabled
    case 'fxaa-enabled':
      return currentState.fxaaEnabled !== baseState.fxaaEnabled
    case 'bloom-strength':
      return currentState.bloomStrength !== baseState.bloomStrength
    case 'bloom-radius':
      return currentState.bloomRadius !== baseState.bloomRadius
    case 'bloom-threshold':
      return currentState.bloomThreshold !== baseState.bloomThreshold
    default:
      return false
  }
}

function resolvePreferredQualityProfile(
  state: Pick<PostProcessingState, 'qualityProfile' | 'resolutionStrategy' | 'resolutionScale'>,
  preferredQualityProfile: PostProcessingQualityProfile | null
): PostProcessingQualityProfile | null {
  if (state.qualityProfile) {
    return state.qualityProfile
  }

  if (!preferredQualityProfile) {
    return null
  }

  return state.resolutionStrategy === getResolutionStrategyForQualityProfile(preferredQualityProfile) &&
    state.resolutionScale === getResolutionScaleForQualityProfile(preferredQualityProfile)
    ? preferredQualityProfile
    : null
}

function resolvePreferredBloomStyle(
  state: Pick<
    PostProcessingState,
    'bloomStyle' | 'bloomEnabled' | 'bloomStrength' | 'bloomRadius' | 'bloomThreshold'
  >,
  preferredBloomStyle: PostProcessingBloomStyle | null
): PostProcessingBloomStyle | null {
  if (state.bloomStyle) {
    return state.bloomStyle
  }

  if (!preferredBloomStyle || state.bloomEnabled !== true) {
    return null
  }

  const preferredBloomState = getBloomStyleState(preferredBloomStyle)
  return state.bloomStrength === preferredBloomState.bloomStrength &&
    state.bloomRadius === preferredBloomState.bloomRadius &&
    state.bloomThreshold === preferredBloomState.bloomThreshold
    ? preferredBloomStyle
    : null
}

function resolvePreferredOutputStyle(
  state: Pick<
    PostProcessingState,
    'outputStyle' | 'toneMapping' | 'toneMappingExposure' | 'outputColorSpace'
  >,
  preferredOutputStyle: PostProcessingOutputStyle | null
): PostProcessingOutputStyle | null {
  if (state.outputStyle) {
    return state.outputStyle
  }

  if (!preferredOutputStyle) {
    return null
  }

  const preferredOutputState = getOutputStyleState(preferredOutputStyle)
  return state.toneMapping === preferredOutputState.toneMapping &&
    state.toneMappingExposure === preferredOutputState.toneMappingExposure &&
    state.outputColorSpace === preferredOutputState.outputColorSpace
    ? preferredOutputStyle
    : null
}

function resolvePreferredAntiAliasingStyle(
  state: Pick<PostProcessingState, 'antiAliasingStyle' | 'fxaaEnabled'>,
  preferredAntiAliasingStyle: PostProcessingAntiAliasingStyle | null
): PostProcessingAntiAliasingStyle | null {
  if (state.antiAliasingStyle) {
    return state.antiAliasingStyle
  }

  if (!preferredAntiAliasingStyle) {
    return null
  }

  return state.fxaaEnabled === getAntiAliasingStyleState(preferredAntiAliasingStyle).fxaaEnabled
    ? preferredAntiAliasingStyle
    : null
}

function resolveDerivedViewMode(
  state: Pick<
    PostProcessingState,
    | 'viewMode'
    | 'enabled'
    | 'passOrder'
    | 'resolutionStrategy'
    | 'resolutionScale'
    | 'outlineStyle'
    | 'outlineScope'
    | 'toneMapping'
    | 'toneMappingExposure'
    | 'outputColorSpace'
    | 'outlineEnabled'
    | 'bloomEnabled'
    | 'fxaaEnabled'
    | 'bloomStrength'
    | 'bloomRadius'
    | 'bloomThreshold'
  >
): PostProcessingViewMode | null {
  if (state.viewMode) {
    return state.viewMode
  }

  const viewModes: PostProcessingViewMode[] = ['browse', 'inspect', 'present']
  return viewModes.find((viewMode) => matchesViewModeState(state, getViewModeState(viewMode))) ?? null
}

function matchesViewModeState(
  state: Pick<
    PostProcessingState,
    | 'enabled'
    | 'passOrder'
    | 'resolutionStrategy'
    | 'resolutionScale'
    | 'outlineStyle'
    | 'outlineScope'
    | 'toneMapping'
    | 'toneMappingExposure'
    | 'outputColorSpace'
    | 'outlineEnabled'
    | 'bloomEnabled'
    | 'fxaaEnabled'
    | 'bloomStrength'
    | 'bloomRadius'
    | 'bloomThreshold'
  >,
  viewModeState: ReturnType<typeof getViewModeState>
): boolean {
  return (
    state.enabled === viewModeState.enabled &&
    state.passOrder === viewModeState.passOrder &&
    state.resolutionStrategy === viewModeState.resolutionStrategy &&
    state.resolutionScale === viewModeState.resolutionScale &&
    state.outlineStyle === viewModeState.outlineStyle &&
    state.outlineScope === viewModeState.outlineScope &&
    state.toneMapping === viewModeState.toneMapping &&
    state.toneMappingExposure === viewModeState.toneMappingExposure &&
    state.outputColorSpace === viewModeState.outputColorSpace &&
    state.outlineEnabled === viewModeState.outlineEnabled &&
    state.bloomEnabled === viewModeState.bloomEnabled &&
    state.fxaaEnabled === viewModeState.fxaaEnabled &&
    state.bloomStrength === viewModeState.bloomStrength &&
    state.bloomRadius === viewModeState.bloomRadius &&
    state.bloomThreshold === viewModeState.bloomThreshold
  )
}

function resolveDerivedVisualStyle(
  state: Pick<
    PostProcessingState,
    | 'visualStyle'
    | 'passOrder'
    | 'bloomStyle'
    | 'outlineStyle'
    | 'outlineScope'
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
  >
): PostProcessingVisualStyle | null {
  if (state.visualStyle) {
    return state.visualStyle
  }

  const visualStyles: PostProcessingVisualStyle[] = ['technical', 'balanced', 'cinematic']
  return (
    visualStyles.find((visualStyle) => matchesVisualStyleState(state, getVisualStyleState(visualStyle))) ??
    null
  )
}

function matchesVisualStyleState(
  state: Pick<
    PostProcessingState,
    | 'passOrder'
    | 'outlineStyle'
    | 'outlineScope'
    | 'outlineEnabled'
    | 'bloomEnabled'
    | 'fxaaEnabled'
    | 'bloomStrength'
    | 'bloomRadius'
    | 'bloomThreshold'
    | 'toneMapping'
    | 'toneMappingExposure'
    | 'outputColorSpace'
  >,
  visualStyleState: ReturnType<typeof getVisualStyleState>
): boolean {
  return (
    state.passOrder === visualStyleState.passOrder &&
    state.outlineStyle === visualStyleState.outlineStyle &&
    state.outlineScope === visualStyleState.outlineScope &&
    state.outlineEnabled === visualStyleState.outlineEnabled &&
    state.bloomEnabled === visualStyleState.bloomEnabled &&
    state.fxaaEnabled === visualStyleState.fxaaEnabled &&
    state.bloomStrength === visualStyleState.bloomStrength &&
    state.bloomRadius === visualStyleState.bloomRadius &&
    state.bloomThreshold === visualStyleState.bloomThreshold &&
    state.toneMapping === visualStyleState.toneMapping &&
    state.toneMappingExposure === visualStyleState.toneMappingExposure &&
    state.outputColorSpace === visualStyleState.outputColorSpace
  )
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
  | 'outlineScope'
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
        outlineScope: 'all',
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
        outlineScope: 'all',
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
        outlineScope: 'all',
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

function getViewModeState(
  mode: PostProcessingViewMode
): Pick<
  PostProcessingState,
  | 'enabled'
  | 'preset'
  | 'viewMode'
  | 'visualStyle'
  | 'qualityProfile'
  | 'passOrder'
  | 'resolutionStrategy'
  | 'resolutionScale'
  | 'bloomStyle'
  | 'outlineStyle'
  | 'outlineScope'
  | 'outputStyle'
  | 'antiAliasingStyle'
  | 'toneMapping'
  | 'toneMappingExposure'
  | 'outputColorSpace'
  | 'outlineEnabled'
  | 'bloomEnabled'
  | 'fxaaEnabled'
  | 'bloomStrength'
  | 'bloomRadius'
  | 'bloomThreshold'
> {
  switch (mode) {
    case 'browse':
      return {
        enabled: true,
        preset: null,
        viewMode: 'browse',
        visualStyle: null,
        qualityProfile: 'balanced',
        passOrder: 'outline-before-bloom',
        resolutionStrategy: 'auto-balanced',
        resolutionScale: 1,
        bloomStyle: null,
        outlineStyle: 'soft',
        outlineScope: 'hover-only',
        outputStyle: 'neutral',
        antiAliasingStyle: 'balanced',
        toneMapping: 'none',
        toneMappingExposure: 1,
        outputColorSpace: 'srgb',
        outlineEnabled: true,
        bloomEnabled: false,
        fxaaEnabled: true,
        bloomStrength: 0.8,
        bloomRadius: 0.2,
        bloomThreshold: 0.85,
      }
    case 'inspect':
      return {
        enabled: true,
        preset: null,
        viewMode: 'inspect',
        visualStyle: null,
        qualityProfile: 'quality',
        passOrder: 'outline-before-bloom',
        resolutionStrategy: 'auto-quality',
        resolutionScale: 1.25,
        bloomStyle: null,
        outlineStyle: 'bold',
        outlineScope: 'selection-only',
        outputStyle: 'vivid',
        antiAliasingStyle: 'refined',
        toneMapping: 'linear',
        toneMappingExposure: 1.05,
        outputColorSpace: 'srgb',
        outlineEnabled: true,
        bloomEnabled: false,
        fxaaEnabled: true,
        bloomStrength: 0.8,
        bloomRadius: 0.2,
        bloomThreshold: 0.85,
      }
    case 'present':
    default:
      return {
        enabled: true,
        preset: null,
        viewMode: 'present',
        visualStyle: null,
        qualityProfile: 'quality',
        passOrder: 'bloom-before-outline',
        resolutionStrategy: 'auto-quality',
        resolutionScale: 1.25,
        bloomStyle: 'dramatic',
        outlineStyle: 'balanced',
        outlineScope: 'all',
        outputStyle: 'filmic',
        antiAliasingStyle: 'refined',
        toneMapping: 'aces',
        toneMappingExposure: 1.1,
        outputColorSpace: 'srgb',
        outlineEnabled: true,
        bloomEnabled: true,
        fxaaEnabled: true,
        bloomStrength: 1.2,
        bloomRadius: 0.3,
        bloomThreshold: 0.68,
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

function isHoverOutlineScopeEnabled(scope: PostProcessingOutlineScope): boolean {
  return scope === 'all' || scope === 'hover-only'
}

function isSelectionOutlineScopeEnabled(scope: PostProcessingOutlineScope): boolean {
  return scope === 'all' || scope === 'selection-only'
}






