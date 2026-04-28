import { DEFAULT_ENGINE_CONFIG } from '../config/defaults'
import { Logger } from './Logger'
import type {
  CapabilitySummary,
  CerebroErrorPayload,
  DiagnosticDegradationRecord,
  DiagnosticRecord,
  DiagnosticsRuntimeState,
  DiagnosticsSnapshot,
  EnvironmentSummary,
  FeatureConfigSummary,
  RendererDiagnosticsStateInput,
  ResourceLoadSummary,
  SceneDiagnosticsSummary,
  ViewportDiagnosticsState,
} from './types'

interface DiagnosticsManagerOptions {
  enabled: boolean
  maxStoredErrors: number
  maxStoredEvents: number
  sdkVersion: string
}

/**
 * 收敛运行期诊断信息，向外提供可序列化的只读快照。
 */
export class DiagnosticsManager {
  private readonly errors: CerebroErrorPayload[] = []
  private readonly events: DiagnosticRecord[] = []
  private readonly degradations: DiagnosticDegradationRecord[] = []
  private backend: DiagnosticsSnapshot['backend'] = 'unknown'
  private features: string[] = []
  private capabilities: CapabilitySummary = {
    requestedBackend: 'auto',
    resolvedBackend: 'unknown',
    selectionMode: null,
    selectionReason: null,
    webgl: null,
    webgpu: null,
    webgl2: null,
    antialias: null,
    precision: null,
    fallbackApplied: false,
    fallbackReason: null,
  }
  private featureConfig: FeatureConfigSummary = cloneFeatureConfigSummary(
    DEFAULT_ENGINE_CONFIG.features
  )
  private resources: ResourceLoadSummary = {
    started: 0,
    succeeded: 0,
    failed: 0,
    lastResourceUrl: null,
    lastFailureCode: null,
  }
  private readonly environment: EnvironmentSummary = this.captureEnvironmentSummary()
  private scene: SceneDiagnosticsSummary = {
    rootChildren: 0,
    totalObjects: 0,
    loadedModelCount: 0,
    loadedModelNames: [],
  }
  private runtimeState: DiagnosticsRuntimeState = {
    engineState: 'idle',
    rendererInitialized: false,
    viewport: null,
  }

  constructor(
    private readonly logger: Logger,
    private readonly options: DiagnosticsManagerOptions
  ) {}

  public recordEvent(record: Omit<DiagnosticRecord, 'timestamp'>): void {
    if (!this.options.enabled) {
      return
    }

    const nextRecord: DiagnosticRecord = {
      timestamp: Date.now(),
      ...record,
    }

    this.events.push(nextRecord)
    this.trimBuffer(this.events, this.options.maxStoredEvents)
    this.logger.log(nextRecord)
  }

  public recordError(error: Omit<CerebroErrorPayload, 'timestamp'>): void {
    if (!this.options.enabled) {
      return
    }

    const nextError: CerebroErrorPayload = {
      timestamp: Date.now(),
      ...error,
    }

    this.errors.push(nextError)
    this.trimBuffer(this.errors, this.options.maxStoredErrors)
    this.logger.log({
      timestamp: nextError.timestamp,
      level: nextError.level,
      module: nextError.module,
      event: nextError.action ?? 'error',
      message: nextError.message,
      code: nextError.code,
      phase: nextError.phase,
      context: nextError.context,
    })
  }

  public markMostRecentErrorRecovered(input: {
    code?: string
    module?: string
    action?: string
    recoveredBy: string
    recoveryReason: string
    fallbackApplied?: boolean
    fallbackTarget?: string
  }): void {
    if (!this.options.enabled) {
      return
    }

    const errorIndex = findMostRecentRecoverableErrorIndex(this.errors, input)

    if (errorIndex < 0) {
      return
    }

    const matchedError = this.errors[errorIndex]

    if (!matchedError) {
      return
    }

    this.errors[errorIndex] = {
      ...matchedError,
      recovered: true,
      recoveredBy: input.recoveredBy,
      recoveryReason: input.recoveryReason,
      fallbackApplied: input.fallbackApplied ?? matchedError.fallbackApplied,
      fallbackTarget: input.fallbackTarget ?? matchedError.fallbackTarget,
    }
  }

  public recordDegradation(
    record: Omit<DiagnosticDegradationRecord, 'timestamp'>
  ): void {
    if (!this.options.enabled) {
      return
    }

    const lastRecord = this.degradations[this.degradations.length - 1]

    if (lastRecord && hasSameDegradationSignature(lastRecord, record)) {
      return
    }

    const nextRecord: DiagnosticDegradationRecord = {
      timestamp: Date.now(),
      ...record,
    }

    this.degradations.push(nextRecord)
    this.trimBuffer(this.degradations, this.options.maxStoredEvents)
  }

  public setEngineState(state: DiagnosticsRuntimeState['engineState']): void {
    this.runtimeState = {
      ...this.runtimeState,
      engineState: state,
    }
  }

  public setRendererState(input: RendererDiagnosticsStateInput): void {
    this.backend = input.backend
    this.features = [...input.features]
    this.capabilities = { ...input.capabilities }
    this.runtimeState = {
      ...this.runtimeState,
      rendererInitialized: input.initialized,
    }
  }

  public setFeatureConfigSummary(summary: FeatureConfigSummary): void {
    this.featureConfig = cloneFeatureConfigSummary(summary)
  }

  public setViewportState(state: ViewportDiagnosticsState | null): void {
    this.runtimeState = {
      ...this.runtimeState,
      viewport: state ? { ...state } : null,
    }
  }

  public setSceneState(state: SceneDiagnosticsSummary): void {
    this.scene = {
      ...state,
      loadedModelNames: [...state.loadedModelNames],
    }
  }

  public trackResourceLoadStart(resourceUrl: string): void {
    this.resources = {
      ...this.resources,
      started: this.resources.started + 1,
      lastResourceUrl: resourceUrl,
    }
  }

  public trackResourceLoadSuccess(resourceUrl: string): void {
    this.resources = {
      ...this.resources,
      succeeded: this.resources.succeeded + 1,
      lastResourceUrl: resourceUrl,
      lastFailureCode: null,
    }
  }

  public trackResourceLoadFailure(resourceUrl: string, errorCode: string): void {
    this.resources = {
      ...this.resources,
      failed: this.resources.failed + 1,
      lastResourceUrl: resourceUrl,
      lastFailureCode: errorCode,
    }
  }

  /**
   * 获取当前诊断快照。
   */
  public getSnapshot(): DiagnosticsSnapshot {
    // 返回副本而不是内部引用，避免外部调用方误改诊断缓冲区中的运行态数据。
    return {
      sdkVersion: this.options.sdkVersion,
      backend: this.backend,
      features: [...this.features],
      capabilities: { ...this.capabilities },
      featureConfig: cloneFeatureConfigSummary(this.featureConfig),
      resources: { ...this.resources },
      environment: { ...this.environment },
      scene: {
        ...this.scene,
        loadedModelNames: [...this.scene.loadedModelNames],
      },
      runtime: {
        ...this.runtimeState,
        viewport: this.runtimeState.viewport
          ? { ...this.runtimeState.viewport }
          : null,
      },
      recentDegradations: this.degradations.map(cloneDiagnosticDegradationRecord),
      recentEvents: [...this.events],
      recentErrors: [...this.errors],
    }
  }

  private captureEnvironmentSummary(): EnvironmentSummary {
    if (typeof navigator === 'undefined') {
      return {
        language: null,
        platform: null,
        userAgent: null,
      }
    }

    return {
      language: navigator.language ?? null,
      platform: navigator.platform ?? null,
      userAgent: navigator.userAgent ?? null,
    }
  }

  private trimBuffer<T>(collection: T[], maxSize: number): void {
    if (collection.length <= maxSize) {
      return
    }

    // 固定长度缓冲区优先保留最近记录，避免诊断数据在长时间运行后无界增长。
    collection.splice(0, collection.length - maxSize)
  }
}

function cloneFeatureConfigSummary(summary: FeatureConfigSummary): FeatureConfigSummary {
  return {
    environment: {
      ...summary.environment,
    },
    postprocessing: {
      ...summary.postprocessing,
    },
    shadow: {
      ...summary.shadow,
    },
    webgpuPostfx: {
      ...summary.webgpuPostfx,
    },
    xr: {
      ...summary.xr,
    },
    physics: {
      ...summary.physics,
    },
  }
}

function cloneDiagnosticDegradationRecord(
  record: DiagnosticDegradationRecord
): DiagnosticDegradationRecord {
  return {
    ...record,
    context: record.context ? { ...record.context } : undefined,
  }
}

function hasSameDegradationSignature(
  previous: DiagnosticDegradationRecord,
  next: Omit<DiagnosticDegradationRecord, 'timestamp'>
): boolean {
  return (
    previous.module === next.module &&
    previous.target === next.target &&
    previous.kind === next.kind &&
    previous.backend === next.backend &&
    previous.reason === next.reason &&
    previous.phase === next.phase &&
    JSON.stringify(previous.context ?? null) === JSON.stringify(next.context ?? null)
  )
}

function findMostRecentRecoverableErrorIndex(
  errors: CerebroErrorPayload[],
  input: {
    code?: string
    module?: string
    action?: string
  }
): number {
  for (let index = errors.length - 1; index >= 0; index -= 1) {
    const error = errors[index]

    if (!error) {
      continue
    }

    if (input.code && error.code !== input.code) {
      continue
    }

    if (input.module && error.module !== input.module) {
      continue
    }

    if (input.action && error.action !== input.action) {
      continue
    }

    return index
  }

  return -1
}
