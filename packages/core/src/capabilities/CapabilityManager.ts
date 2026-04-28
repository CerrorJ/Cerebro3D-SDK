import type { EngineContext } from '../core/EngineContext'
import type { CapabilityState } from '../core/facades'
import type { FeatureName } from '../config/feature-types'
import type {
  CapabilitySummary,
  RendererDiagnosticsStateInput,
} from '../diagnostics/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type {
  RenderBackendKind,
  RenderBackendState,
  RenderFeatureSupportMode,
  RenderFeatureSupportState,
} from '../render/types'

interface CapabilityResolutionInput {
  backend: RenderBackendState
  features: string[]
  capabilities: Pick<CapabilitySummary, 'webgl2' | 'antialias' | 'precision'>
  selectionMode?: CapabilitySummary['selectionMode']
  selectionReason?: CapabilitySummary['selectionReason']
  fallbackApplied?: boolean
  fallbackReason?: string | null
}

/**
 * 维护当前环境探测结果与已解析的渲染能力快照。
 */
export class CapabilityManager implements LifecycleParticipant {
  private stateValue: CapabilityState
  private runtimeFeatures: string[] = []
  private managedFeatureSupportStates: Partial<
    Record<FeatureName, RenderFeatureSupportState>
  > = {}

  constructor(private readonly context: EngineContext) {
    this.stateValue = {
      backend: 'unknown',
      features: [],
      summary: this.createBaseSummary(),
    }
  }

  public init(): void {
    const summary = this.probeEnvironmentCapabilities()
    this.runtimeFeatures = []
    this.managedFeatureSupportStates = {}
    this.stateValue = {
      backend: 'unknown',
      features: this.composeFeatures(summary, 'unknown', this.runtimeFeatures),
      summary,
    }
  }

  public get state(): Readonly<CapabilityState> {
    return {
      backend: this.stateValue.backend,
      features: this.composeFeatures(
        this.stateValue.summary,
        this.stateValue.backend,
        this.runtimeFeatures
      ),
      summary: { ...this.stateValue.summary },
    }
  }

  public hasFeature(feature: string): boolean {
    const managedFeatureQuery = parseManagedFeatureQuery(feature)

    if (managedFeatureQuery) {
      if (managedFeatureQuery.kind === 'config') {
        const featureEnabled = this.context.configManager.isFeatureEnabled(managedFeatureQuery.name)

        return managedFeatureQuery.expectedEnabled === null
          ? featureEnabled
          : featureEnabled === managedFeatureQuery.expectedEnabled
      }

      const supportState = this.managedFeatureSupportStates[managedFeatureQuery.name]

      if (!supportState) {
        return managedFeatureQuery.expectedMode === null
          ? this.context.configManager.isFeatureEnabled(managedFeatureQuery.name)
          : false
      }

      return managedFeatureQuery.expectedMode === null
        ? supportState.mode !== 'unsupported'
        : supportState.mode === managedFeatureQuery.expectedMode
    }

    return this.state.features.includes(feature)
  }

  public setManagedFeatureSupport(
    featureName: FeatureName,
    supportState: RenderFeatureSupportState
  ): void {
    this.managedFeatureSupportStates = {
      ...this.managedFeatureSupportStates,
      [featureName]: { ...supportState },
    }
    this.stateValue = {
      ...this.stateValue,
      features: this.composeFeatures(
        this.stateValue.summary,
        this.stateValue.backend,
        this.runtimeFeatures
      ),
    }
  }

  public clearManagedFeatureSupportStates(): void {
    this.managedFeatureSupportStates = {}
    this.stateValue = {
      ...this.stateValue,
      features: this.composeFeatures(
        this.stateValue.summary,
        this.stateValue.backend,
        this.runtimeFeatures
      ),
    }
  }

  public toCurrentRendererDiagnosticsState(
    initialized: boolean
  ): RendererDiagnosticsStateInput {
    return {
      backend: this.stateValue.backend,
      capabilities: { ...this.stateValue.summary },
      features: this.composeFeatures(
        this.stateValue.summary,
        this.stateValue.backend,
        this.runtimeFeatures
      ),
      initialized,
    }
  }

  public supportsBackend(backend: RenderBackendKind): boolean {
    if (backend === 'webgpu') {
      return this.stateValue.summary.webgpu === true
    }

    return this.stateValue.summary.webgl === true
  }

  public resolveBackend(input: CapabilityResolutionInput): void {
    const summary = this.composeResolvedSummary(input)
    this.runtimeFeatures = [...input.features]

    this.stateValue = {
      backend: input.backend,
      features: this.composeFeatures(summary, input.backend, this.runtimeFeatures),
      summary,
    }
  }

  public toRendererDiagnosticsState(
    input: CapabilityResolutionInput
  ): RendererDiagnosticsStateInput {
    const capabilities = this.composeResolvedSummary(input)
    const runtimeFeatures = [...input.features]

    return {
      backend: input.backend,
      capabilities,
      features: this.composeFeatures(capabilities, input.backend, runtimeFeatures),
      initialized: input.backend !== 'unknown',
    }
  }

  private createBaseSummary(): CapabilitySummary {
    return {
      requestedBackend: this.context.configManager.renderer.backend,
      resolvedBackend: 'unknown',
      selectionMode: null,
      selectionReason: null,
      webgl: null,
      webgpu: null,
      webgl2: null,
      antialias: this.context.configManager.renderer.antialias,
      precision: null,
      fallbackApplied: false,
      fallbackReason: null,
    }
  }

  private probeEnvironmentCapabilities(): CapabilitySummary {
    const webGpuSupported = this.probeWebGpuSupport()
    const webGlSupport = this.probeWebGlSupport()

    return {
      requestedBackend: this.context.configManager.renderer.backend,
      resolvedBackend: 'unknown',
      selectionMode: null,
      selectionReason: null,
      webgl: webGlSupport.webgl,
      webgpu: webGpuSupported,
      webgl2: webGlSupport.webgl2,
      antialias: this.context.configManager.renderer.antialias,
      precision: null,
      fallbackApplied: false,
      fallbackReason: null,
    }
  }

  private buildProbeFeatures(summary: CapabilitySummary): string[] {
    const features = this.buildConfiguredFeatureMarkers()

    if (summary.webgl === true) {
      features.push('webgl-available')
    }

    if (summary.webgl2 === true) {
      features.push('webgl2-available')
    }

    if (summary.webgpu === true) {
      features.push('webgpu-available')
    }

    if (summary.antialias === true) {
      features.push('antialias-requested')
    }

    features.push(`requested-backend:${summary.requestedBackend}`)

    return features
  }

  private buildConfiguredFeatureMarkers(): string[] {
    const features: string[] = []

    MANAGED_FEATURE_NAMES.forEach((featureName) => {
      const featureEnabled = this.context.configManager.isFeatureEnabled(featureName)

      features.push(`feature:${featureName}:${featureEnabled ? 'enabled' : 'disabled'}`)

      if (featureEnabled) {
        features.push(`feature:${featureName}`)
      }
    })

    return features
  }

  private composeFeatures(
    summary: CapabilitySummary,
    backend: RenderBackendState,
    features: string[]
  ): string[] {
    const probeFeatures = this.buildProbeFeatures(summary)
    const managedSupportMarkers = this.buildManagedSupportMarkers()

    if (backend === 'unknown') {
      return [...new Set([...probeFeatures, ...managedSupportMarkers])]
    }

    return [...new Set([...probeFeatures, ...managedSupportMarkers, ...features])]
  }

  private buildManagedSupportMarkers(): string[] {
    const markers: string[] = []

    MANAGED_FEATURE_NAMES.forEach((featureName) => {
      const supportState = this.managedFeatureSupportStates[featureName]

      if (!supportState) {
        return
      }

      markers.push(`support:${featureName}:${supportState.mode}`)
    })

    return markers
  }

  private composeResolvedSummary(input: CapabilityResolutionInput): CapabilitySummary {
    return {
      ...this.stateValue.summary,
      resolvedBackend: input.backend,
      selectionMode: input.selectionMode ?? null,
      selectionReason: input.selectionReason ?? null,
      webgl2: input.capabilities.webgl2,
      antialias: input.capabilities.antialias,
      precision: input.capabilities.precision,
      fallbackApplied: input.fallbackApplied ?? false,
      fallbackReason: input.fallbackReason ?? null,
    }
  }

  private probeWebGpuSupport(): boolean | null {
    if (typeof navigator === 'undefined') {
      return null
    }

    return typeof navigator.gpu !== 'undefined'
  }

  private probeWebGlSupport(): {
    webgl: boolean | null
    webgl2: boolean | null
  } {
    if (typeof document === 'undefined') {
      return {
        webgl: null,
        webgl2: null,
      }
    }

    const canvas = document.createElement('canvas')
    if (typeof canvas.getContext !== 'function') {
      return {
        webgl: null,
        webgl2: null,
      }
    }

    const webgl2Context = canvas.getContext('webgl2')
    if (webgl2Context) {
      return {
        webgl: true,
        webgl2: true,
      }
    }

    const webglContext =
      canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl')

    return {
      webgl: webglContext !== null,
      webgl2: false,
    }
  }
}

const MANAGED_FEATURE_NAMES: FeatureName[] = [
  'environment',
  'postprocessing',
  'shadow',
  'webgpuPostfx',
  'xr',
  'physics',
]

function parseManagedFeatureQuery(
  feature: string
): {
  name: FeatureName
  kind: 'config' | 'support'
  expectedEnabled?: boolean | null
  expectedMode?: RenderFeatureSupportMode | null
} | null {
  if ((MANAGED_FEATURE_NAMES as string[]).includes(feature)) {
    return {
      name: feature as FeatureName,
      kind: 'support',
      expectedMode: null,
    }
  }

  const managedFeaturePrefix = 'feature:'
  const supportFeaturePrefix = 'support:'

  if (feature.startsWith(managedFeaturePrefix)) {
    const [, featureName, featureStatus] = feature.split(':')

    if (!featureName) {
      return null
    }

    if (!(MANAGED_FEATURE_NAMES as string[]).includes(featureName)) {
      return null
    }

    if (featureStatus === undefined || featureStatus === 'enabled') {
      return {
        name: featureName as FeatureName,
        kind: 'config',
        expectedEnabled: true,
      }
    }

    if (featureStatus === 'disabled') {
      return {
        name: featureName as FeatureName,
        kind: 'config',
        expectedEnabled: false,
      }
    }

    return null
  }

  if (!feature.startsWith(supportFeaturePrefix)) {
    return null
  }

  const [, featureName, supportMode] = feature.split(':')

  if (!featureName) {
    return null
  }

  if (!(MANAGED_FEATURE_NAMES as string[]).includes(featureName)) {
    return null
  }

  if (
    supportMode !== 'native' &&
    supportMode !== 'degraded' &&
    supportMode !== 'unsupported'
  ) {
    return null
  }

  return {
    name: featureName as FeatureName,
    kind: 'support',
    expectedMode: supportMode,
  }
}
