import type {
  XRProviderRuntimeBindingContext,
  XRProviderSessionContext,
  XRProviderStartResult,
  XRRuntimeProvider,
  XRSessionMode,
} from './types'
import type { WebGLRenderer } from 'three'

export type NativeWebXRSession = NonNullable<ReturnType<WebGLRenderer['xr']['getSession']>>

/** Native XRSystem request surface, preserving the native session return type. */
export interface NativeWebXRRuntime {
  requestSession(
    mode: XRSessionMode,
    options?: WebXRRuntimeSessionInit
  ): Promise<NativeWebXRSession>
}

export interface WebXRRuntime {
  requestSession(
    mode: XRSessionMode,
    options?: WebXRRuntimeSessionInit
  ): Promise<WebXRRuntimeSession>
}

export interface WebXRRuntimeSessionInit {
  requiredFeatures?: string[]
  optionalFeatures?: string[]
}

export interface WebXRRuntimeSession {
  inputSources?: Iterable<WebXRRuntimeInputSource> | WebXRRuntimeInputSource[]
  requestReferenceSpace?(type: string): Promise<WebXRRuntimeReferenceSpace>
  requestHitTestSource?(
    options: WebXRRuntimeHitTestSourceOptions
  ): Promise<WebXRRuntimeHitTestSource>
  requestAnimationFrame?(
    callback: (time: number, frame: unknown) => void
  ): number
  cancelAnimationFrame?(handle: number): void
  end?(): void | Promise<void>
}

export interface WebXRRuntimeReferenceSpace {}

export interface WebXRRuntimeInputSource {
  handedness?: string
  targetRayMode?: string
  profiles?: string[]
}

export interface WebXRRuntimeHitTestSourceOptions {
  space: WebXRRuntimeReferenceSpace
  entityTypes?: string[]
}

export interface WebXRRuntimeHitTestSource {
  cancel?(): void
}

export interface WebXRRuntimeRenderLoopProbeOptions {
  timeoutMs?: number
}

export interface WebXRRuntimeProviderSessionRuntime {
  session: WebXRRuntimeSession
  referenceSpaces: Map<string, WebXRRuntimeReferenceSpace>
  inputSources: Map<string, WebXRRuntimeInputSource | null>
  hitTestSources: Map<string, WebXRRuntimeHitTestSource>
}

export interface WebXRRuntimeProviderOptions {
  xr: WebXRRuntime | NativeWebXRRuntime | (() => WebXRRuntime | NativeWebXRRuntime | null)
  renderLoopProbe?: boolean | WebXRRuntimeRenderLoopProbeOptions
  sessionInit?:
    | WebXRRuntimeSessionInit
    | ((context: XRProviderSessionContext) => WebXRRuntimeSessionInit | undefined)
  requestSession?(
    context: XRProviderSessionContext,
    runtime: WebXRRuntimeProviderSessionRuntime
  ): void | XRProviderStartResult | Promise<void | XRProviderStartResult>
  resolveReferenceSpace?(
    context: XRProviderRuntimeBindingContext,
    runtime: WebXRRuntimeProviderSessionRuntime,
    referenceSpace: WebXRRuntimeReferenceSpace
  ): void | Promise<void>
  resolveInputSource?(
    context: XRProviderRuntimeBindingContext,
    runtime: WebXRRuntimeProviderSessionRuntime,
    inputSource: WebXRRuntimeInputSource | null
  ): void | Promise<void>
  createHitTestSource?(
    context: XRProviderRuntimeBindingContext,
    runtime: WebXRRuntimeProviderSessionRuntime,
    hitTestSource: WebXRRuntimeHitTestSource
  ): void | Promise<void>
  disposeRuntimeBinding?(
    context: XRProviderRuntimeBindingContext,
    runtime: WebXRRuntimeProviderSessionRuntime
  ): void | Promise<void>
  endSession?(
    context: XRProviderSessionContext,
    runtime: WebXRRuntimeProviderSessionRuntime
  ): void | Promise<void>
}

export function createWebXRRuntimeProvider(
  options: WebXRRuntimeProviderOptions
): XRRuntimeProvider {
  const sessions = new Map<string, WebXRRuntimeProviderSessionRuntime>()
  const pendingRequests = new Map<string, { cancelled: boolean }>()
  const ended = new WeakSet<WebXRRuntimeProviderSessionRuntime>()
  const nativeEnded = new WeakSet<WebXRRuntimeSession>()
  const nativeEndListeners = new WeakMap<WebXRRuntimeProviderSessionRuntime, () => void>()

  const cleanupRuntime = async (context: XRProviderSessionContext, runtime: WebXRRuntimeProviderSessionRuntime) => {
    if (ended.has(runtime)) return
    ended.add(runtime)
    const key = toSessionRuntimeKey(context)
    if (sessions.get(key) === runtime) sessions.delete(key)
    const failures: unknown[] = []
    for (const source of runtime.hitTestSources.values()) {
      try { source.cancel?.() } catch (error) { failures.push(error) }
    }
    try { await options.endSession?.(cloneSessionContext(context), runtime) } catch (error) { failures.push(error) }
    try {
      if (!nativeEnded.has(runtime.session)) await runtime.session.end?.()
    } catch (error) { failures.push(error) }
    const native = runtime.session as unknown as Partial<NativeWebXRSession>
    const listener = nativeEndListeners.get(runtime)
    try { if (listener) native.removeEventListener?.('end', listener) } catch (error) { failures.push(error) }
    nativeEndListeners.delete(runtime)
    runtime.hitTestSources.clear()
    runtime.referenceSpaces.clear()
    runtime.inputSources.clear()
    if (failures.length) throw failures[0]
  }

  return {
    async requestSession(context: XRProviderSessionContext): Promise<XRProviderStartResult> {
      const xr = resolveXRRuntime(options)
      const key = toSessionRuntimeKey(context)
      if (pendingRequests.has(key) || sessions.has(key)) throw new Error('WebXRRuntimeProvider session is already starting or active.')
      const request = { cancelled: false }
      pendingRequests.set(key, request)
      let runtime: WebXRRuntimeProviderSessionRuntime | null = null
      try {
        const session = await xr.requestSession(context.mode, resolveSessionInit(context, options))
        runtime = { session, referenceSpaces: new Map(), inputSources: new Map(), hitTestSources: new Map() }
        const native = session as unknown as Partial<NativeWebXRSession>
        if (native.addEventListener) {
          const onEnd = () => nativeEnded.add(session)
          native.addEventListener('end', onEnd)
          nativeEndListeners.set(runtime, onEnd)
        }
        if (request.cancelled) throw new Error('WebXRRuntimeProvider session ended while its request was pending.')
        sessions.set(key, runtime)
        const result = await options.requestSession?.(cloneSessionContext(context), runtime)
        if (request.cancelled || nativeEnded.has(session) || sessions.get(key) !== runtime) throw new Error('WebXRRuntimeProvider session ended during startup.')
        const renderLoopProbe = await probeWebXRRenderLoop(session, options.renderLoopProbe)
        if (request.cancelled || nativeEnded.has(session) || sessions.get(key) !== runtime) throw new Error('WebXRRuntimeProvider session ended during startup.')
        return mergeProviderStartResult(context, result, renderLoopProbe)
      } catch (error) {
        if (runtime) {
          try { await cleanupRuntime(context, runtime) } catch { /* Preserve the request/start failure. */ }
        }
        throw error
      } finally {
        if (pendingRequests.get(key) === request) pendingRequests.delete(key)
      }
    },

    getNativeSession(context) {
      const runtime = sessions.get(toSessionRuntimeKey(context))
      return runtime && !nativeEnded.has(runtime.session) ? runtime.session as unknown as NativeWebXRSession : null
    },

    async resolveReferenceSpace(context: XRProviderRuntimeBindingContext): Promise<void> {
      const runtime = getSessionRuntime(sessions, context)

      if (!runtime.session.requestReferenceSpace) {
        throw new Error('WebXRRuntimeProvider requires session.requestReferenceSpace.')
      }

      const referenceSpaceType = context.runtimeBinding.referenceSpaceType ?? 'local'
      const referenceSpace = await runtime.session.requestReferenceSpace(referenceSpaceType)
      if (sessions.get(toSessionRuntimeKey(context)) !== runtime) throw new Error('WebXRRuntimeProvider session ended while resolving a reference space.')
      runtime.referenceSpaces.set(context.runtimeBinding.id, referenceSpace)
      await options.resolveReferenceSpace?.(
        cloneRuntimeBindingContext(context),
        runtime,
        referenceSpace
      )
    },

    async resolveInputSource(context: XRProviderRuntimeBindingContext): Promise<void> {
      const runtime = getSessionRuntime(sessions, context)
      const inputSource = resolveInputSource(runtime.session, context)
      runtime.inputSources.set(context.runtimeBinding.id, inputSource)
      await options.resolveInputSource?.(
        cloneRuntimeBindingContext(context),
        runtime,
        inputSource
      )
    },

    async createHitTestSource(context: XRProviderRuntimeBindingContext): Promise<void> {
      const runtime = getSessionRuntime(sessions, context)

      if (!runtime.session.requestHitTestSource) {
        throw new Error('WebXRRuntimeProvider requires session.requestHitTestSource.')
      }

      const referenceSpaceBindingId = context.runtimeBinding.referenceSpaceBindingId
      const referenceSpace = referenceSpaceBindingId
        ? runtime.referenceSpaces.get(referenceSpaceBindingId)
        : [...runtime.referenceSpaces.values()][0]

      if (!referenceSpace) {
        throw new Error(
          `WebXRRuntimeProvider hit-test binding "${context.runtimeBinding.id}" requires a resolved reference space.`
        )
      }

      const hitTestSource = await runtime.session.requestHitTestSource({
        space: referenceSpace,
        entityTypes:
          context.runtimeBinding.entityTypes.length > 0
            ? [...context.runtimeBinding.entityTypes]
            : undefined,
      })
      if (!hitTestSource) throw new Error('WebXRRuntimeProvider did not receive a hit-test source.')
      if (sessions.get(toSessionRuntimeKey(context)) !== runtime) {
        try { hitTestSource.cancel?.() } catch { /* Preserve cancellation. */ }
        throw new Error('WebXRRuntimeProvider session ended while creating a hit-test source.')
      }
      runtime.hitTestSources.set(context.runtimeBinding.id, hitTestSource)
      await options.createHitTestSource?.(
        cloneRuntimeBindingContext(context),
        runtime,
        hitTestSource
      )
    },

    async disposeRuntimeBinding(context: XRProviderRuntimeBindingContext): Promise<void> {
      const runtime = sessions.get(toSessionRuntimeKey(context))

      if (!runtime) {
        return
      }

      const hitTestSource = runtime.hitTestSources.get(context.runtimeBinding.id)
      runtime.hitTestSources.delete(context.runtimeBinding.id)
      runtime.referenceSpaces.delete(context.runtimeBinding.id)
      runtime.inputSources.delete(context.runtimeBinding.id)
      const failures: unknown[] = []
      try { hitTestSource?.cancel?.() } catch (error) { failures.push(error) }
      try { await options.disposeRuntimeBinding?.(cloneRuntimeBindingContext(context), runtime) } catch (error) { failures.push(error) }
      if (failures.length) throw failures[0]
    },

    async endSession(context: XRProviderSessionContext): Promise<void> {
      const key = toSessionRuntimeKey(context)
      const request = pendingRequests.get(key)
      if (request) request.cancelled = true
      const runtime = sessions.get(key)

      if (!runtime) {
        return
      }

      await cleanupRuntime(context, runtime)
    },
  }
}

function mergeProviderStartResult(
  context: XRProviderSessionContext,
  result: void | XRProviderStartResult,
  renderLoopProbe: WebXRRenderLoopProbeResult
): XRProviderStartResult {
  const baseResult =
    result ?? {
      status: 'started' as const,
      label: context.sessionLabel ?? context.sessionId,
      metrics: {
        capabilityBindingCount: context.capabilityBindings.length,
        runtimeBindingCount: context.runtimeBindings.length,
        requiredCapabilityCount: context.capabilityBindings.filter(
          (binding) => binding.required
        ).length,
        optionalCapabilityCount: context.capabilityBindings.filter(
          (binding) => !binding.required
        ).length,
      },
      messages: ['WebXR runtime session was requested.'],
    }

  return {
    ...baseResult,
    metrics: {
      ...(baseResult.metrics ?? {}),
      ...renderLoopProbe.metrics,
    },
    messages: [...(baseResult.messages ?? []), ...renderLoopProbe.messages],
  }
}

interface WebXRRenderLoopProbeResult {
  metrics: {
    renderLoopProbeCount?: number
    renderFrameCount?: number
    renderLoopDurationMs?: number | null
  }
  messages: string[]
}

async function probeWebXRRenderLoop(
  session: WebXRRuntimeSession,
  options: WebXRRuntimeProviderOptions['renderLoopProbe']
): Promise<WebXRRenderLoopProbeResult> {
  if (!options) {
    return {
      metrics: {},
      messages: [],
    }
  }

  if (!session.requestAnimationFrame) {
    return {
      metrics: {
        renderLoopProbeCount: 1,
        renderFrameCount: 0,
        renderLoopDurationMs: null,
      },
      messages: ['WebXR render-loop probe was skipped because requestAnimationFrame is unavailable.'],
    }
  }

  const timeoutMs =
    typeof options === 'object' && Number.isFinite(options.timeoutMs)
      ? Math.max(0, Number(options.timeoutMs))
      : 1_000
  const startedAt =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now()

  return await new Promise<WebXRRenderLoopProbeResult>((resolve) => {
    let settled = false
    let frameHandle: number | null = null
    const timeoutHandle = setTimeout(() => {
      if (settled) {
        return
      }

      settled = true
      if (frameHandle !== null) {
        try { session.cancelAnimationFrame?.(frameHandle) } catch { /* Always settle the probe timeout. */ }
      }
      resolve({
        metrics: {
          renderLoopProbeCount: 1,
          renderFrameCount: 0,
          renderLoopDurationMs: timeoutMs,
        },
        messages: ['WebXR render-loop probe timed out before the first frame.'],
      })
    }, timeoutMs)

    try {
      frameHandle = session.requestAnimationFrame?.((_time, _frame) => {
        if (settled) {
          return
        }

        settled = true
        clearTimeout(timeoutHandle)
        const finishedAt =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now()
        resolve({
          metrics: {
            renderLoopProbeCount: 1,
            renderFrameCount: 1,
            renderLoopDurationMs: Math.max(0, finishedAt - startedAt),
          },
          messages: ['WebXR render-loop probe observed the first XR frame.'],
        })
      }) ?? null
    } catch (error) {
      settled = true
      clearTimeout(timeoutHandle)
      resolve({
        metrics: {
          renderLoopProbeCount: 1,
          renderFrameCount: 0,
          renderLoopDurationMs: null,
        },
        messages: [`WebXR render-loop probe failed: ${toErrorMessage(error)}.`],
      })
    }
  })
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function resolveXRRuntime(options: WebXRRuntimeProviderOptions): WebXRRuntime {
  const xr = typeof options.xr === 'function' ? options.xr() : options.xr

  if (!xr) {
    throw new Error('WebXRRuntimeProvider requires an available XR runtime.')
  }

  return xr as WebXRRuntime
}

function resolveSessionInit(
  context: XRProviderSessionContext,
  options: WebXRRuntimeProviderOptions
): WebXRRuntimeSessionInit | undefined {
  const sessionInit =
    typeof options.sessionInit === 'function'
      ? options.sessionInit(context)
      : options.sessionInit

  if (!sessionInit) {
    return undefined
  }

  return {
    requiredFeatures: sessionInit.requiredFeatures
      ? [...sessionInit.requiredFeatures]
      : undefined,
    optionalFeatures: sessionInit.optionalFeatures
      ? [...sessionInit.optionalFeatures]
      : undefined,
  }
}

function resolveInputSource(
  session: WebXRRuntimeSession,
  context: XRProviderRuntimeBindingContext
): WebXRRuntimeInputSource | null {
  const inputSources = session.inputSources ? Array.from(session.inputSources) : []
  const requestedHandedness = context.runtimeBinding.handedness
  const requestedTargetRayMode = context.runtimeBinding.targetRayMode
  const requestedProfile = context.runtimeBinding.profile

  return (
    inputSources.find((inputSource) => {
      const handednessMatches =
        !requestedHandedness ||
        requestedHandedness === 'any' ||
        inputSource.handedness === requestedHandedness
      const targetRayModeMatches =
        !requestedTargetRayMode ||
        requestedTargetRayMode === 'any' ||
        inputSource.targetRayMode === requestedTargetRayMode
      const profileMatches =
        !requestedProfile || inputSource.profiles?.includes(requestedProfile) === true

      return handednessMatches && targetRayModeMatches && profileMatches
    }) ?? null
  )
}

function getSessionRuntime(
  sessions: Map<string, WebXRRuntimeProviderSessionRuntime>,
  context: { sessionId: string; startCount: number }
): WebXRRuntimeProviderSessionRuntime {
  const runtime = sessions.get(toSessionRuntimeKey(context))

  if (!runtime) {
    throw new Error(
      `WebXRRuntimeProvider session "${context.sessionId}" start "${context.startCount}" has no runtime.`
    )
  }

  return runtime
}

function toSessionRuntimeKey(context: { sessionId: string; startCount: number }): string {
  return `${context.sessionId}:${context.startCount}`
}

function cloneSessionContext(context: XRProviderSessionContext): XRProviderSessionContext {
  return {
    ...context,
    capabilityBindings: context.capabilityBindings.map((binding) => ({ ...binding })),
    runtimeBindings: context.runtimeBindings.map((binding) => ({
      ...binding,
      entityTypes: [...binding.entityTypes],
    })),
  }
}

function cloneRuntimeBindingContext(
  context: XRProviderRuntimeBindingContext
): XRProviderRuntimeBindingContext {
  return {
    ...cloneSessionContext(context),
    runtimeBinding: {
      ...context.runtimeBinding,
      entityTypes: [...context.runtimeBinding.entityTypes],
    },
  }
}
