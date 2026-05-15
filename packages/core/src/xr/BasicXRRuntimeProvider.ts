import type {
  XRProviderRuntimeBindingContext,
  XRProviderSessionContext,
  XRProviderStartResult,
  XRRuntimeProvider,
  XRSessionCapabilityBindingSnapshot,
  XRSessionRuntimeBindingSnapshot,
} from './types'

export interface BasicXRRuntimeProviderOptions {
  requestSession?(
    context: XRProviderSessionContext
  ): void | XRProviderStartResult | Promise<void | XRProviderStartResult>
  resolveReferenceSpace?(context: XRProviderRuntimeBindingContext): void | Promise<void>
  resolveInputSource?(context: XRProviderRuntimeBindingContext): void | Promise<void>
  createHitTestSource?(context: XRProviderRuntimeBindingContext): void | Promise<void>
  disposeRuntimeBinding?(context: XRProviderRuntimeBindingContext): void | Promise<void>
  endSession?(context: XRProviderSessionContext): void | Promise<void>
}

export interface BasicXRRuntimeProviderSessionSnapshot {
  sessionId: string
  sessionLabel: string | null
  mode: XRProviderSessionContext['mode']
  startCount: number
  capabilityBindings: XRSessionCapabilityBindingSnapshot[]
  runtimeBindings: XRSessionRuntimeBindingSnapshot[]
  resolvedRuntimeBindingIds: string[]
  ended: boolean
}

export interface BasicXRRuntimeProviderSnapshot {
  activeSessionCount: number
  sessions: BasicXRRuntimeProviderSessionSnapshot[]
}

export interface BasicXRRuntimeProvider extends XRRuntimeProvider {
  getSnapshot(): BasicXRRuntimeProviderSnapshot
}

interface BasicXRRuntimeProviderSessionRuntime {
  sessionId: string
  sessionLabel: string | null
  mode: XRProviderSessionContext['mode']
  startCount: number
  capabilityBindings: XRSessionCapabilityBindingSnapshot[]
  runtimeBindings: XRSessionRuntimeBindingSnapshot[]
  resolvedRuntimeBindingIds: Set<string>
  ended: boolean
}

export function createBasicXRRuntimeProvider(
  options: BasicXRRuntimeProviderOptions = {}
): BasicXRRuntimeProvider {
  const sessions = new Map<string, BasicXRRuntimeProviderSessionRuntime>()

  return {
    async requestSession(context: XRProviderSessionContext): Promise<XRProviderStartResult> {
      sessions.set(toSessionRuntimeKey(context), {
        sessionId: context.sessionId,
        sessionLabel: context.sessionLabel,
        mode: context.mode,
        startCount: context.startCount,
        capabilityBindings: context.capabilityBindings.map(cloneCapabilityBinding),
        runtimeBindings: context.runtimeBindings.map(cloneRuntimeBinding),
        resolvedRuntimeBindingIds: new Set(),
        ended: false,
      })
      const result = await options.requestSession?.(cloneSessionContext(context))

      return (
        result ?? {
          status: 'started',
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
        }
      )
    },

    async resolveReferenceSpace(context: XRProviderRuntimeBindingContext): Promise<void> {
      markRuntimeBindingResolved(sessions, context)
      await options.resolveReferenceSpace?.(cloneRuntimeBindingContext(context))
    },

    async resolveInputSource(context: XRProviderRuntimeBindingContext): Promise<void> {
      markRuntimeBindingResolved(sessions, context)
      await options.resolveInputSource?.(cloneRuntimeBindingContext(context))
    },

    async createHitTestSource(context: XRProviderRuntimeBindingContext): Promise<void> {
      markRuntimeBindingResolved(sessions, context)
      await options.createHitTestSource?.(cloneRuntimeBindingContext(context))
    },

    async disposeRuntimeBinding(context: XRProviderRuntimeBindingContext): Promise<void> {
      const runtime = sessions.get(toSessionRuntimeKey(context))

      if (runtime) {
        runtime.resolvedRuntimeBindingIds.delete(context.runtimeBinding.id)
      }

      await options.disposeRuntimeBinding?.(cloneRuntimeBindingContext(context))
    },

    async endSession(context: XRProviderSessionContext): Promise<void> {
      const runtime = sessions.get(toSessionRuntimeKey(context))

      if (runtime) {
        runtime.ended = true

        if (runtime.resolvedRuntimeBindingIds.size === 0) {
          sessions.delete(toSessionRuntimeKey(context))
        }
      }

      await options.endSession?.(cloneSessionContext(context))
    },

    getSnapshot(): BasicXRRuntimeProviderSnapshot {
      return {
        activeSessionCount: sessions.size,
        sessions: [...sessions.values()].map((session) => ({
          sessionId: session.sessionId,
          sessionLabel: session.sessionLabel,
          mode: session.mode,
          startCount: session.startCount,
          capabilityBindings: session.capabilityBindings.map(cloneCapabilityBinding),
          runtimeBindings: session.runtimeBindings.map(cloneRuntimeBinding),
          resolvedRuntimeBindingIds: [...session.resolvedRuntimeBindingIds],
          ended: session.ended,
        })),
      }
    },
  }
}

function markRuntimeBindingResolved(
  sessions: Map<string, BasicXRRuntimeProviderSessionRuntime>,
  context: XRProviderRuntimeBindingContext
): void {
  const runtime = getOrCreateSessionRuntime(sessions, context)
  runtime.resolvedRuntimeBindingIds.add(context.runtimeBinding.id)
}

function getOrCreateSessionRuntime(
  sessions: Map<string, BasicXRRuntimeProviderSessionRuntime>,
  context: XRProviderSessionContext
): BasicXRRuntimeProviderSessionRuntime {
  const key = toSessionRuntimeKey(context)
  const runtime =
    sessions.get(key) ??
    ({
      sessionId: context.sessionId,
      sessionLabel: context.sessionLabel,
      mode: context.mode,
      startCount: context.startCount,
      capabilityBindings: context.capabilityBindings.map(cloneCapabilityBinding),
      runtimeBindings: context.runtimeBindings.map(cloneRuntimeBinding),
      resolvedRuntimeBindingIds: new Set(),
      ended: false,
    } satisfies BasicXRRuntimeProviderSessionRuntime)

  sessions.set(key, runtime)
  return runtime
}

function toSessionRuntimeKey(context: { sessionId: string; startCount: number }): string {
  return `${context.sessionId}:${context.startCount}`
}

function cloneSessionContext(context: XRProviderSessionContext): XRProviderSessionContext {
  return {
    ...context,
    capabilityBindings: context.capabilityBindings.map(cloneCapabilityBinding),
    runtimeBindings: context.runtimeBindings.map(cloneRuntimeBinding),
  }
}

function cloneRuntimeBindingContext(
  context: XRProviderRuntimeBindingContext
): XRProviderRuntimeBindingContext {
  return {
    ...cloneSessionContext(context),
    runtimeBinding: cloneRuntimeBinding(context.runtimeBinding),
  }
}

function cloneCapabilityBinding(
  binding: XRSessionCapabilityBindingSnapshot
): XRSessionCapabilityBindingSnapshot {
  return {
    ...binding,
  }
}

function cloneRuntimeBinding(
  binding: XRSessionRuntimeBindingSnapshot
): XRSessionRuntimeBindingSnapshot {
  return {
    ...binding,
    entityTypes: [...binding.entityTypes],
  }
}
