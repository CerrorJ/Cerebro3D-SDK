/**
 * 事件映射中可用的事件名键。
 */
export type EventKey<TEventMap> = Extract<keyof TEventMap, string>

/**
 * 基于事件映射推导出的监听器函数签名。
 */
export type EventHandler<
  TEventMap,
  TEventKey extends keyof TEventMap,
> = TEventMap[TEventKey] extends unknown[]
  ? (...args: TEventMap[TEventKey]) => void
  : never
