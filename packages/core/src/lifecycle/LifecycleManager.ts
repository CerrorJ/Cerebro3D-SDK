import {
  CerebroError,
  normalizeToCerebroErrorPayload,
} from '../diagnostics/CerebroError'
import { LIFECYCLE_ERROR_CODES } from '../diagnostics/error-codes'
import type {
  ExecutableLifecyclePhase,
  LifecycleParticipant,
  LifecyclePhase,
  LifecycleRegistration,
} from './types'

/**
 * 统一调度各模块的注册、初始化、启动与释放阶段。
 */
export class LifecycleManager {
  private readonly registrations: LifecycleRegistration[] = []

  /**
   * 注册一个参与生命周期调度的模块实例。
   */
  public register(name: string, instance: LifecycleParticipant): void {
    this.registrations.push({
      name,
      instance,
      attemptedPhases: new Set(),
      completedPhases: new Set(),
    })
  }

  /**
   * 执行指定生命周期阶段。
   */
  public async runPhase(phase: Exclude<LifecyclePhase, 'update'>): Promise<void> {
    const registrations =
      phase === 'dispose'
        // 释放阶段按注册逆序执行，更符合资源依赖的反向拆卸顺序。
        ? [...this.registrations]
            .reverse()
            .filter((registration) => this.shouldDispose(registration))
        : this.registrations
    const disposeErrors: CerebroError[] = []

    for (const registration of registrations) {
      const hook = registration.instance[phase]
      if (!hook) {
        continue
      }

      registration.attemptedPhases.add(phase)
      try {
        await hook.call(registration.instance)
        registration.completedPhases.add(phase)
      } catch (error) {
        const lifecycleError = this.createLifecycleError(
          registration.name,
          phase,
          error
        )

        if (phase === 'dispose') {
          // 即使某个模块释放失败，也继续尝试释放其余模块，避免资源泄漏扩大。
          disposeErrors.push(lifecycleError)
          continue
        }

        throw lifecycleError
      }
    }

    if (disposeErrors.length > 0) {
      throw new CerebroError({
        code: LIFECYCLE_ERROR_CODES.HOOK_FAILED,
        level: 'error',
        message: `Lifecycle dispose failed for ${disposeErrors.length} participant(s).`,
        module: 'LifecycleManager',
        phase: 'dispose',
        action: 'runPhase',
        context: {
          participants: disposeErrors.map((error) => error.payload.context?.participant),
        },
        cause: disposeErrors.map((error) => error.payload),
      })
    }
  }

  /**
   * 返回当前注册表快照。
   */
  public getRegistrations(): ReadonlyArray<LifecycleRegistration> {
    return this.registrations
  }

  private shouldDispose(registration: LifecycleRegistration): boolean {
    if (registration.completedPhases.has('dispose')) {
      return false
    }

    // Several managers allocate in their constructor or at runtime and have no
    // setup hooks (model loader, cache, scene, compute, textures, etc.). They
    // still own resources and must participate in teardown.
    const hasSetupHook = Boolean(
      registration.instance.register || registration.instance.init || registration.instance.start
    )
    if (!hasSetupHook) return true

    // 只有真正进入过建立链路的模块才需要释放，避免对未完成初始化的对象做多余清理。
    return [...registration.attemptedPhases].some((phase) =>
      this.isSetupPhase(phase)
    )
  }

  private isSetupPhase(phase: ExecutableLifecyclePhase): boolean {
    return phase === 'register' || phase === 'init' || phase === 'start'
  }

  private createLifecycleError(
    participant: string,
    phase: Exclude<LifecyclePhase, 'update'>,
    error: unknown
  ): CerebroError {
    return new CerebroError(
      normalizeToCerebroErrorPayload(error, {
        code: LIFECYCLE_ERROR_CODES.HOOK_FAILED,
        level: phase === 'dispose' ? 'error' : 'fatal',
        message: `Lifecycle phase "${phase}" failed for participant "${participant}".`,
        module: 'LifecycleManager',
        phase,
        action: `${participant}.${phase}`,
        context: {
          participant,
        },
      })
    )
  }
}
