import type { ConfigManager } from '../config/ConfigManager'
import type { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import type { EventBus } from '../events/EventBus'

export class EngineContext {
  constructor(
    public readonly container: HTMLElement,
    public readonly configManager: ConfigManager,
    public readonly eventBus: EventBus,
    public readonly diagnosticsManager: DiagnosticsManager
  ) {}
}
