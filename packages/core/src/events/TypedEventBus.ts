import type { EventHandler, EventKey } from './event-types'

type EventArgs<TEventMap, TEventKey extends keyof TEventMap> =
  TEventMap[TEventKey] extends unknown[] ? TEventMap[TEventKey] : never

/**
 * 事件监听器抛错时传递给错误处理器的上下文。
 */
export interface EventListenerErrorContext<TEventMap extends object> {
  event: EventKey<TEventMap>
  args: unknown[]
  error: unknown
}

/**
 * 通用类型化事件总线。
 */
export class TypedEventBus<TEventMap extends object> {
  private listeners = new Map<EventKey<TEventMap>, Set<(...args: unknown[]) => void>>()

  constructor(
    private readonly onListenerError?: (
      context: EventListenerErrorContext<TEventMap>
    ) => void
  ) {}

  /**
   * 订阅事件。
   */
  public on<TEventKey extends EventKey<TEventMap>>(
    event: TEventKey,
    callback: EventHandler<TEventMap, TEventKey>
  ): void {
    const listeners = this.listeners.get(event) ?? new Set()
    listeners.add(callback as unknown as (...args: unknown[]) => void)
    this.listeners.set(event, listeners)
  }

  /**
   * 取消订阅事件。
   */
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

  /**
   * 触发事件。
   */
  public emit<TEventKey extends EventKey<TEventMap>>(
    event: TEventKey,
    ...args: EventArgs<TEventMap, TEventKey>
  ): void {
    const listeners = this.listeners.get(event)
    if (!listeners) {
      return
    }

    for (const callback of [...listeners]) {
      try {
        callback(...args)
      } catch (error) {
        this.onListenerError?.({
          event,
          args: [...args],
          error,
        })
      }
    }
  }

  /**
   * 清空全部监听器。
   */
  public clear(): void {
    this.listeners.clear()
  }
}
