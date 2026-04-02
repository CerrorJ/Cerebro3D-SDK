import type { EventHandler, EventKey } from './event-types'

type EventArgs<TEventMap, TEventKey extends keyof TEventMap> =
  TEventMap[TEventKey] extends unknown[] ? TEventMap[TEventKey] : never

export class TypedEventBus<TEventMap extends object> {
  private listeners = new Map<EventKey<TEventMap>, Set<(...args: unknown[]) => void>>()

  public on<TEventKey extends EventKey<TEventMap>>(
    event: TEventKey,
    callback: EventHandler<TEventMap, TEventKey>
  ): void {
    const listeners = this.listeners.get(event) ?? new Set()
    listeners.add(callback as unknown as (...args: unknown[]) => void)
    this.listeners.set(event, listeners)
  }

  public off<TEventKey extends EventKey<TEventMap>>(
    event: TEventKey,
    callback: EventHandler<TEventMap, TEventKey>
  ): void {
    const listeners = this.listeners.get(event)
    if (!listeners) {
      return
    }

    listeners.delete(callback as unknown as (...args: unknown[]) => void)

    if (listeners.size === 0) {
      this.listeners.delete(event)
    }
  }

  public emit<TEventKey extends EventKey<TEventMap>>(
    event: TEventKey,
    ...args: EventArgs<TEventMap, TEventKey>
  ): void {
    const listeners = this.listeners.get(event)
    if (!listeners) {
      return
    }

    listeners.forEach((callback) => {
      callback(...args)
    })
  }

  public clear(): void {
    this.listeners.clear()
  }
}
