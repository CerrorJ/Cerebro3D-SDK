import type { EngineEventMap } from './event-map'
import { TypedEventBus } from './TypedEventBus'

export class EventBus extends TypedEventBus<EngineEventMap> {}
