import type { ConfigManager } from '../config/ConfigManager'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { EventBus } from '../events/EventBus'
import type { RendererManager } from '../render/RendererManager'

/**
 * 内部共享运行上下文。
 * 用于在各个 manager 之间传递稳定的宿主资源与基础设施引用。
 */
export class EngineContext {
  public readonly container: HTMLElement
  public readonly configManager: ConfigManager
  public readonly eventBus: EventBus
  public readonly diagnosticsManager: DiagnosticsManager
  public rendererManager: RendererManager | null = null

  constructor(
    container: HTMLElement,
    configManager: ConfigManager,
    eventBus: EventBus,
    diagnosticsManager: DiagnosticsManager
  ) {
    this.container = container
    this.configManager = configManager
    this.eventBus = eventBus
    this.diagnosticsManager = diagnosticsManager
  }
}
