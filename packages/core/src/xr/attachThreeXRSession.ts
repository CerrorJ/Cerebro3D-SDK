import type { WebGLRenderer } from 'three'
import type { NativeWebXRSession } from './WebXRRuntimeProvider'

/**
 * Keep the real native session identity while isolating Three's asynchronous
 * setup from its synchronous end handler. Three r183 can otherwise execute
 * WebGLAnimation.stop before its animation context exists.
 */
export function attachThreeXRSession(
  renderer: Pick<WebGLRenderer, 'xr'>,
  session: NativeWebXRSession,
  onCleanupFailure: (error: unknown) => void
): Promise<void> {
  const target = session as unknown as EventTarget
  const add = target.addEventListener
  const remove = target.removeEventListener
  const ownAdd = Object.getOwnPropertyDescriptor(target, 'addEventListener')
  const ownRemove = Object.getOwnPropertyDescriptor(target, 'removeEventListener')
  const listeners = new Map<EventListenerOrEventListenerObject, EventListener>()
  let settled = false
  let deferredEnd: Event | null = null

  const report = (error: unknown) => {
    try { onCleanupFailure(error) } catch { /* Cleanup must preserve the setup failure. */ }
  }
  const restore = (name: 'addEventListener' | 'removeEventListener', descriptor: PropertyDescriptor | undefined) => {
    if (descriptor) Object.defineProperty(target, name, descriptor)
    else delete (target as unknown as Record<string, unknown>)[name]
  }
  const invokeEnd = (listener: EventListenerOrEventListenerObject, event: Event) => {
    const wrapped = listeners.get(listener)
    if (!wrapped) return
    const previousRemove = Object.getOwnPropertyDescriptor(target, 'removeEventListener')
    try {
      Object.defineProperty(target, 'removeEventListener', { configurable: true, writable: true,
        value: (type: string, candidate: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions) =>
          remove.call(target, type, type === 'end' && candidate ? listeners.get(candidate) ?? candidate : candidate, options),
      })
      if (typeof listener === 'function') listener.call(target, event)
      else listener.handleEvent(event)
    } catch (error) { report(error) }
    finally {
      listeners.delete(listener)
      try { remove.call(target, 'end', wrapped) } catch (error) { report(error) }
      try { restore('removeEventListener', previousRemove) } catch (error) { report(error) }
    }
  }
  const finish = (failed: boolean) => {
    settled = true
    // Failed partial setup still needs Three's registered resource cleanup.
    const event = deferredEnd ?? (failed ? new Event('end') : null)
    if (event) for (const listener of [...listeners.keys()]) invokeEnd(listener, event)
  }

  let attachment: Promise<void>
  try {
    Object.defineProperty(target, 'addEventListener', { configurable: true, writable: true,
      value: (type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) => {
        if (type !== 'end' || !listener) return add.call(target, type, listener, options)
        let wrapped = listeners.get(listener)
        if (!wrapped) {
          wrapped = (event) => {
            if (!settled) deferredEnd = event
            else invokeEnd(listener, event)
          }
          listeners.set(listener, wrapped)
        }
        return add.call(target, type, wrapped, options)
      },
    })
    Object.defineProperty(target, 'removeEventListener', { configurable: true, writable: true,
      value: (type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions) =>
        remove.call(target, type, type === 'end' && listener ? listeners.get(listener) ?? listener : listener, options),
    })
    // Never pass a Proxy to WebIDL constructors such as XRWebGLLayer.
    attachment = renderer.xr.setSession(session)
  } catch (error) {
    finish(true)
    return Promise.reject(error)
  } finally {
    try { restore('addEventListener', ownAdd) } catch (error) { report(error) }
    try { restore('removeEventListener', ownRemove) } catch (error) { report(error) }
  }

  return Promise.resolve(attachment).then(
    () => { finish(false) },
    (error) => { finish(true); throw error },
  )
}
