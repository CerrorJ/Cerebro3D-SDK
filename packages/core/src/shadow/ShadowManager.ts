import {
  BasicShadowMap,
  Object3D,
  PCFShadowMap,
  PCFSoftShadowMap,
  type OrthographicCamera,
} from 'three'
import type {
  DiagnosticDegradationRecord,
  DiagnosticRecord,
} from '../diagnostics/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type { LightingManager } from '../lighting/LightingManager'
import type { NativeRendererInstance } from '../render/interfaces'
import type { RendererManager } from '../render/RendererManager'
import type { RenderBackendState, RenderFeatureSupportState } from '../render/types'
import type { ObjectManager } from '../scene/ObjectManager'
import type {
  ShadowObjectSnapshot,
  ShadowQualityPreset,
  ShadowState,
} from './types'

interface ShadowRecord {
  objectId: string
  name: string | null
  castShadow: boolean
  receiveShadow: boolean
  originalFlags: ShadowFlagSnapshot[]
}

interface ShadowFlagSnapshot {
  objectId: string
  castShadow: boolean
  receiveShadow: boolean
}

interface ShadowCapableRenderer {
  isWebGPURenderer?: boolean
  shadowMap: {
    enabled: boolean
    type: number
  }
}

interface DiagnosticsRecorder {
  recordEvent(record: Omit<DiagnosticRecord, 'timestamp'>): void
  recordDegradation(record: Omit<DiagnosticDegradationRecord, 'timestamp'>): void
}

interface ShadowManagerOptions {
  featureEnabled?: boolean
  diagnosticsRecorder?: DiagnosticsRecorder
}

/**
 * 统一维护阴影全局开关、质量预设与对象级 cast/receive 语义。
 */
export class ShadowManager implements LifecycleParticipant {
  private enabled = false
  private quality: ShadowQualityPreset = 'medium'
  private bias = -0.0006
  private normalBias = 0
  private coverage = 40
  private maxDistance = 200
  private readonly records = new Map<string, ShadowRecord>()
  private readonly diagnosticsRecorder: DiagnosticsRecorder | null
  private readonly featureEnabled: boolean
  private lastDegradationSignature: string | null = null

  constructor(
    private readonly rendererManager: RendererManager,
    private readonly lightingManager: LightingManager,
    private readonly objectManager: ObjectManager,
    options: ShadowManagerOptions = {}
  ) {
    this.featureEnabled = options.featureEnabled ?? true
    this.diagnosticsRecorder = options.diagnosticsRecorder ?? null
  }

  public init(): void {
    const support = this.getSupportState()
    this.enabled = support.mode === 'native' ? this.enabled : false
    this.applyRendererShadowState()
    this.recordSupportDegradation(support)
    if (!this.featureEnabled) {
      return
    }
    this.applyQuality()
  }

  public dispose(): void {
    this.clearAll()
    this.enabled = false
    this.applyRendererShadowState()
  }

  /**
   * 当前阴影状态快照。
   */
  public get state(): Readonly<ShadowState> {
    const objects = [...this.records.values()].map<ShadowObjectSnapshot>((record) => ({
      objectId: record.objectId,
      name: record.name,
      castShadow: record.castShadow,
      receiveShadow: record.receiveShadow,
    }))

    return {
      enabled: this.enabled,
      support: this.getSupportState(),
      quality: this.quality,
      bias: this.bias,
      normalBias: this.normalBias,
      coverage: this.coverage,
      maxDistance: this.maxDistance,
      castObjectCount: objects.filter((item) => item.castShadow).length,
      receiveObjectCount: objects.filter((item) => item.receiveShadow).length,
      objects,
    }
  }

  public setEnabled(enabled: boolean): void {
    this.recordRuntimeSupportDegradation('setEnabled', this.getSupportState(), {
      enabled,
    })
    this.enabled = this.supportsRuntimeShadow() ? enabled : false
    this.applyRendererShadowState()
  }

  public setQuality(quality: ShadowQualityPreset): void {
    this.recordRuntimeSupportDegradation('setQuality', this.getSupportState(), {
      quality,
    })
    if (!this.supportsRuntimeShadow()) {
      return
    }

    this.quality = quality
    this.applyQuality()
  }

  public setBias(bias: number): void {
    this.recordRuntimeSupportDegradation('setBias', this.getSupportState(), {
      bias,
    })
    if (!this.supportsRuntimeShadow()) {
      return
    }

    this.bias = clampNumber(bias, -0.05, 0.05, this.bias)
    this.applyShadowCameraSettings()
  }

  public setNormalBias(normalBias: number): void {
    this.recordRuntimeSupportDegradation('setNormalBias', this.getSupportState(), {
      normalBias,
    })
    if (!this.supportsRuntimeShadow()) {
      return
    }

    this.normalBias = clampNumber(normalBias, 0, 5, this.normalBias)
    this.applyShadowCameraSettings()
  }

  public setCoverage(coverage: number): void {
    this.recordRuntimeSupportDegradation('setCoverage', this.getSupportState(), {
      coverage,
    })
    if (!this.supportsRuntimeShadow()) {
      return
    }

    this.coverage = clampNumber(coverage, 1, 500, this.coverage)
    this.applyShadowCameraSettings()
  }

  public setMaxDistance(maxDistance: number): void {
    this.recordRuntimeSupportDegradation('setMaxDistance', this.getSupportState(), {
      maxDistance,
    })
    if (!this.supportsRuntimeShadow()) {
      return
    }

    this.maxDistance = clampNumber(maxDistance, 1, 1000, this.maxDistance)
    this.applyShadowCameraSettings()
  }

  public setCastShadowByName(name: string, enabled: boolean): boolean {
    const object = this.objectManager.findByName(name)

    if (!object) {
      return false
    }

    return this.setCastShadow(object, enabled)
  }

  public setCastShadowById(objectId: string, enabled: boolean): boolean {
    const object = this.objectManager.findById(objectId)

    if (!object) {
      return false
    }

    return this.setCastShadow(object, enabled)
  }

  public setReceiveShadowByName(name: string, enabled: boolean): boolean {
    const object = this.objectManager.findByName(name)

    if (!object) {
      return false
    }

    return this.setReceiveShadow(object, enabled)
  }

  public setReceiveShadowById(objectId: string, enabled: boolean): boolean {
    const object = this.objectManager.findById(objectId)

    if (!object) {
      return false
    }

    return this.setReceiveShadow(object, enabled)
  }

  public clearByName(name: string): boolean {
    const object = this.objectManager.findByName(name)

    if (!object) {
      return false
    }

    return this.clearObjectState(object)
  }

  public clearById(objectId: string): boolean {
    const object = this.objectManager.findById(objectId)

    if (!object) {
      return false
    }

    return this.clearObjectState(object)
  }

  public clearAll(): void {
    const objectIds = [...this.records.keys()]

    objectIds.forEach((objectId) => {
      const record = this.records.get(objectId)
      const object = this.objectManager.findById(objectId)

      if (!object || !record) {
        this.records.delete(objectId)
        return
      }

      this.restoreShadowFlags(object, record.originalFlags)
      this.records.delete(objectId)
    })
  }

  private setCastShadow(object: Object3D, enabled: boolean): boolean {
    if (!this.supportsRuntimeShadow()) {
      this.recordRuntimeSupportDegradation('setCastShadow', this.getSupportState(), {
        objectId: object.uuid,
        objectName: object.name.length > 0 ? object.name : null,
        enabled,
      })
      return false
    }

    const record = this.ensureRecord(object)
    this.applyShadowFlags(object, enabled, record.receiveShadow)
    record.castShadow = enabled
    this.records.set(record.objectId, record)
    return true
  }

  private setReceiveShadow(object: Object3D, enabled: boolean): boolean {
    if (!this.supportsRuntimeShadow()) {
      this.recordRuntimeSupportDegradation('setReceiveShadow', this.getSupportState(), {
        objectId: object.uuid,
        objectName: object.name.length > 0 ? object.name : null,
        enabled,
      })
      return false
    }

    const record = this.ensureRecord(object)
    this.applyShadowFlags(object, record.castShadow, enabled)
    record.receiveShadow = enabled
    this.records.set(record.objectId, record)
    return true
  }

  private clearObjectState(object: Object3D): boolean {
    const record = this.records.get(object.uuid)

    if (!record) {
      return true
    }

    this.restoreShadowFlags(object, record.originalFlags)
    this.records.delete(object.uuid)
    return true
  }

  private ensureRecord(object: Object3D): ShadowRecord {
    return this.records.get(object.uuid) ?? {
      objectId: object.uuid,
      name: object.name.length > 0 ? object.name : null,
      castShadow: false,
      receiveShadow: false,
      originalFlags: this.captureShadowFlags(object),
    }
  }

  private applyShadowFlags(
    root: Object3D,
    castShadow: boolean,
    receiveShadow: boolean
  ): void {
    root.traverse((object) => {
      const shadowObject = object as Object3D & {
        castShadow?: boolean
        receiveShadow?: boolean
      }

      if ('castShadow' in shadowObject) {
        shadowObject.castShadow = castShadow
      }

      if ('receiveShadow' in shadowObject) {
        shadowObject.receiveShadow = receiveShadow
      }
    })
  }

  private restoreShadowFlags(root: Object3D, originalFlags: ShadowFlagSnapshot[]): void {
    const originalFlagMap = new Map(
      originalFlags.map((originalFlag) => [originalFlag.objectId, originalFlag])
    )

    root.traverse((object) => {
      const shadowObject = object as Object3D & {
        castShadow?: boolean
        receiveShadow?: boolean
      }
      const originalFlag = originalFlagMap.get(object.uuid)

      if (!originalFlag) {
        return
      }

      if ('castShadow' in shadowObject) {
        shadowObject.castShadow = originalFlag.castShadow
      }

      if ('receiveShadow' in shadowObject) {
        shadowObject.receiveShadow = originalFlag.receiveShadow
      }
    })
  }

  private captureShadowFlags(root: Object3D): ShadowFlagSnapshot[] {
    const originalFlags: ShadowFlagSnapshot[] = []

    root.traverse((object) => {
      const shadowObject = object as Object3D & {
        castShadow?: boolean
        receiveShadow?: boolean
      }

      if (!('castShadow' in shadowObject) && !('receiveShadow' in shadowObject)) {
        return
      }

      originalFlags.push({
        objectId: object.uuid,
        castShadow: shadowObject.castShadow === true,
        receiveShadow: shadowObject.receiveShadow === true,
      })
    })

    return originalFlags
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
    const signature = `${phase}:${action}:${kind}:${support.activeBackend}:${support.reason}:${JSON.stringify(
      context ?? {}
    )}`

    if (this.lastDegradationSignature === signature) {
      return
    }

    this.lastDegradationSignature = signature
    const event =
      kind === 'feature-disabled'
        ? 'shadowFeatureDisabled'
        : kind === 'degraded'
          ? 'shadowCapabilityDegraded'
          : 'shadowCapabilityUnavailable'

    this.diagnosticsRecorder.recordEvent({
      level: 'info',
      module: 'ShadowManager',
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
      module: 'ShadowManager',
      target: 'shadow',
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

  private getSupportState(): RenderFeatureSupportState {
    const activeBackend = this.getActiveBackendState()
    const renderer = this.getShadowRendererCandidate()

    if (!this.featureEnabled) {
      return {
        activeBackend,
        mode: 'unsupported',
        reason: 'ShadowManager is disabled by config.features.shadow.enabled.',
      }
    }

    if ((activeBackend === 'webgl' || activeBackend === 'webgpu') && renderer) {
      return {
        activeBackend,
        mode: 'native',
        reason: null,
      }
    }

    return {
      activeBackend,
      mode: 'unsupported',
      reason:
        activeBackend === 'webgpu'
          ? 'ShadowManager is running on the WebGPU backend, but the active renderer does not expose a stable shadowMap capability yet, so shadow rendering stays disabled.'
          : 'ShadowManager is running before a shadow-capable renderer is resolved, so shadow rendering stays disabled.',
    }
  }

  private supportsRuntimeShadow(): boolean {
    return this.getSupportState().mode === 'native'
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
      if (isWebGPURendererInstance(nativeRenderer)) {
        return 'webgpu'
      }

      return 'webgl'
    }

    const rendererManager = this.rendererManager as RendererManager & {
      instance?: unknown
    }

    return rendererManager.instance ? 'webgl' : 'unknown'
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

    const rendererManager = this.rendererManager as RendererManager & {
      instance?: NativeRendererInstance
    }

    return rendererManager.instance ?? null
  }

  private getShadowRendererCandidate(): ShadowCapableRenderer | null {
    const renderer = this.resolveNativeRenderer()

    if (!renderer || typeof renderer !== 'object' || !('shadowMap' in renderer)) {
      return null
    }

    return renderer as ShadowCapableRenderer
  }

  private getShadowRenderer(): ShadowCapableRenderer | null {
    if (!this.supportsRuntimeShadow()) {
      return null
    }

    return this.getShadowRendererCandidate()
  }

  private applyRendererShadowState(): void {
    const renderer = this.getShadowRenderer()
    const mainLight = this.lightingManager.mainDirectionalLight

    if (!renderer) {
      this.enabled = false
      mainLight.castShadow = false
      return
    }

    renderer.shadowMap.enabled = this.enabled
    mainLight.castShadow = this.enabled
  }

  private applyQuality(): void {
    const renderer = this.getShadowRenderer()
    const mainLight = this.lightingManager.mainDirectionalLight

    switch (this.quality) {
      case 'low':
        if (renderer) {
          renderer.shadowMap.type = BasicShadowMap
        }
        mainLight.shadow.mapSize.set(512, 512)
        this.bias = -0.0012
        this.normalBias = 0
        break
      case 'high':
        if (renderer) {
          renderer.shadowMap.type = PCFSoftShadowMap
        }
        mainLight.shadow.mapSize.set(2048, 2048)
        this.bias = -0.0002
        this.normalBias = 0.02
        break
      case 'medium':
      default:
        if (renderer) {
          renderer.shadowMap.type = PCFShadowMap
        }
        mainLight.shadow.mapSize.set(1024, 1024)
        this.bias = -0.0006
        this.normalBias = 0.01
        break
    }

    this.applyShadowCameraSettings()
  }

  private applyShadowCameraSettings(): void {
    const mainLight = this.lightingManager.mainDirectionalLight
    const shadowCamera = mainLight.shadow.camera as OrthographicCamera

    mainLight.shadow.bias = this.bias
    mainLight.shadow.normalBias = this.normalBias
    shadowCamera.near = 0.5
    shadowCamera.far = this.maxDistance
    shadowCamera.left = -this.coverage
    shadowCamera.right = this.coverage
    shadowCamera.top = this.coverage
    shadowCamera.bottom = -this.coverage
    shadowCamera.updateProjectionMatrix()
  }
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback
  }

  return Math.min(max, Math.max(min, value))
}

function isWebGPURendererInstance(renderer: NativeRendererInstance): boolean {
  return (
    (renderer as ShadowCapableRenderer).isWebGPURenderer === true ||
    renderer.constructor?.name === 'WebGPURenderer'
  )
}
