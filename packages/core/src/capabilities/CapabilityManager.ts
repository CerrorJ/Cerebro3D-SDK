import type { EngineContext } from '../core/EngineContext'
import type { CapabilityState } from '../core/facades'
import type {
  CapabilitySummary,
  RendererDiagnosticsStateInput,
} from '../diagnostics/types'
import type { LifecycleParticipant } from '../lifecycle/types'
import type {
  RenderBackendKind,
  RenderBackendState,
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

  constructor(private readonly context: EngineContext) {
    this.stateValue = {
      backend: 'unknown',
      features: [],
      summary: this.createBaseSummary(),
    }
  }

  public init(): void {
    const summary = this.probeEnvironmentCapabilities()
    this.stateValue = {
      backend: 'unknown',
      features: this.buildProbeFeatures(summary),
      summary,
    }
  }

  public get state(): Readonly<CapabilityState> {
    return {
      backend: this.stateValue.backend,
      features: [...this.stateValue.features],
      summary: { ...this.stateValue.summary },
    }
  }

  public hasFeature(feature: string): boolean {
    return this.stateValue.features.includes(feature)
  }

  public supportsBackend(backend: RenderBackendKind): boolean {
    if (backend === 'webgpu') {
      return this.stateValue.summary.webgpu === true
    }

    return this.stateValue.summary.webgl === true
  }

  public resolveBackend(input: CapabilityResolutionInput): void {
    const summary = this.composeResolvedSummary(input)

    this.stateValue = {
      backend: input.backend,
      features: this.composeFeatures(summary, input.backend, input.features),
      summary,
    }
  }

  public toRendererDiagnosticsState(
    input: CapabilityResolutionInput
  ): RendererDiagnosticsStateInput {
    const capabilities = this.composeResolvedSummary(input)

    return {
      backend: input.backend,
      capabilities,
      features: this.composeFeatures(capabilities, input.backend, input.features),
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
    const features: string[] = []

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

  private composeFeatures(
    summary: CapabilitySummary,
    backend: RenderBackendState,
    features: string[]
  ): string[] {
    const probeFeatures = this.buildProbeFeatures(summary)

    if (backend === 'unknown') {
      return probeFeatures
    }

    return [...new Set([...probeFeatures, ...features])]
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
