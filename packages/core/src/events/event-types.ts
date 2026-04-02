export type EventKey<TEventMap> = Extract<keyof TEventMap, string>

export type EventHandler<
  TEventMap,
  TEventKey extends keyof TEventMap,
> = TEventMap[TEventKey] extends unknown[]
  ? (...args: TEventMap[TEventKey]) => void
  : never
