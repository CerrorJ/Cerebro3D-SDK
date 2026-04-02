import type { Object3D } from 'three'
import { ConfigManager } from '../config/ConfigManager'
import type { EngineOptions } from '../config/types'
import { createEngineModules, registerEngineLifecycle } from './EngineModules'
import { SDK_VERSION } from './constants'
import {
  CerebroError,
  createCerebroErrorFromPayload,
  normalizeToCerebroErrorPayload,
} from '../diagnostics/CerebroError'
import { DiagnosticsManager } from '../diagnostics/DiagnosticsManager'
import { Logger } from '../diagnostics/Logger'
import { CORE_ERROR_CODES } from '../diagnostics/error-codes'
import type { DiagnosticsSnapshot } from '../diagnostics/types'
import { EventBus } from '../events/EventBus'
import type { EventHandler, EventKey } from '../events/event-types'
import type { EngineEventMap } from '../events/event-map'
import { LifecycleManager } from '../lifecycle/LifecycleManager'
import { EngineContext } from './EngineContext'
import type { EngineModules } from './EngineModules'
import type { EngineContainer, EngineRuntimeState } from './types'
import type { SupportedModelExtension } from '../assets/types'
import type { ViewportState } from '../render/types'
import type { CameraState } from './facades'

/**
 * 引擎内部内核。
 * 负责协调配置、模块装配、生命周期和错误兜底。
 */
export class EngineKernel {
  private readonly context: EngineContext
  private readonly lifecycleManager: LifecycleManager
  private readonly modules: EngineModules

  private runtimeState: EngineRuntimeState = 'idle'
  private readonly loadedModels = new Set<Object3D>()

  private constructor(private readonly container: HTMLElement, options: EngineOptions) {
    const configManager = new ConfigManager(options)
    const diagnosticsManager = new DiagnosticsManager(
      new Logger(configManager.diagnostics.logLevel),
      {
        enabled: configManager.diagnostics.enabled,
        maxStoredErrors: configManager.diagnostics.maxStoredErrors,
        maxStoredEvents: configManager.diagnostics.maxStoredEvents,
        sdkVersion: SDK_VERSION,
      }
    )
    diagnosticsManager.setEngineState(this.runtimeState)
    const eventBus = new EventBus(diagnosticsManager)
    this.context = new EngineContext(
      this.container,
      configManager,
      eventBus,
      diagnosticsManager
    )
    this.lifecycleManager = new LifecycleManager()
    this.modules = createEngineModules(this.context)
    registerEngineLifecycle(this.lifecycleManager, this.modules)
  }

  public static async create(
    container: EngineContainer,
    options: EngineOptions = {}
  ): Promise<EngineKernel> {
    const resolvedContainer = resolveContainer(container)
    const kernel = new EngineKernel(resolvedContainer, options)
    await kernel.initialize()
    return kernel
  }

  public async loadLocalModel(file: File): Promise<void> {
    this.assertRunning('loadLocalModel')
    const model = await this.modules.modelLoaderManager.loadFromFile(file)
    this.integrateModel(model)
  }

  public async loadModelFromURL(
    url: string,
    extension?: SupportedModelExtension
  ): Promise<void> {
    this.assertRunning('loadModelFromURL')
    const model = await this.modules.modelLoaderManager.loadFromURL(url, extension)
    this.integrateModel(model)
  }

  public setGridVisible(visible: boolean): void {
    this.assertRunning('setGridVisible')
    this.modules.helperManager.setGridVisible(visible)
  }

  public setAxesVisible(visible: boolean): void {
    this.assertRunning('setAxesVisible')
    this.modules.helperManager.setAxesVisible(visible)
  }

  public resize(): void {
    this.assertRunning('resize')
    this.modules.viewportManager.sync()
  }

  public getCanvasElement(): HTMLCanvasElement {
    this.assertRunning('getCanvasElement')
    return this.modules.rendererManager.domElement
  }

  public getViewportState(): Readonly<ViewportState> {
    this.assertRunning('getViewportState')
    return this.modules.viewportManager.state
  }

  public getCameraState(): Readonly<CameraState> {
    this.assertRunning('getCameraState')
    const camera = this.modules.cameraManager.activeCamera
    return {
      position: [camera.position.x, camera.position.y, camera.position.z],
      aspect: camera.aspect,
      fov: camera.fov,
      near: camera.near,
      far: camera.far,
    }
  }

  public clearModels(): void {
    this.assertRunning('clearModels')

    if (this.loadedModels.size === 0) {
      return
    }

    const models = [...this.loadedModels]
    models.forEach((model) => {
      this.modules.objectManager.disposeObject(model)
      this.loadedModels.delete(model)
    })

    this.context.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'EngineKernel',
      event: 'modelsCleared',
      message: 'Loaded models cleared successfully.',
      phase: 'runtime',
      context: {
        count: models.length,
      },
    })
  }

  public on<TEventKey extends EventKey<EngineEventMap>>(
    event: TEventKey,
    handler: EventHandler<EngineEventMap, TEventKey>
  ): () => void {
    this.assertRunning('on')
    this.context.eventBus.on(event, handler)
    return (): void => {
      this.off(event, handler)
    }
  }

  public off<TEventKey extends EventKey<EngineEventMap>>(
    event: TEventKey,
    handler: EventHandler<EngineEventMap, TEventKey>
  ): void {
    if (this.runtimeState === 'disposed') {
      return
    }

    this.context.eventBus.off(event, handler)
  }

  public getDiagnosticsSnapshot(): DiagnosticsSnapshot {
    return this.context.diagnosticsManager.getSnapshot()
  }

  public async dispose(): Promise<void> {
    if (this.runtimeState === 'disposed') {
      this.context.diagnosticsManager.recordError({
        code: CORE_ERROR_CODES.ENGINE_ALREADY_DISPOSED,
        level: 'warn',
        message: 'Engine kernel has already been disposed.',
        module: 'EngineKernel',
        phase: 'dispose',
        action: 'dispose',
      })
      return
    }

    this.context.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'EngineKernel',
      event: 'engineDisposeStart',
      message: 'Engine kernel dispose started.',
      phase: 'dispose',
    })

    try {
      await this.lifecycleManager.runPhase('dispose')
      this.setState('disposed')
      this.context.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'EngineKernel',
        event: 'engineDisposed',
        message: 'Engine kernel disposed successfully.',
        phase: 'dispose',
      })
    } catch (error) {
      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: CORE_ERROR_CODES.ENGINE_DISPOSE_FAILED,
        level: 'error',
        message: 'Engine kernel dispose failed.',
        module: 'EngineKernel',
        phase: 'dispose',
        action: 'dispose',
      })

      this.context.diagnosticsManager.recordError(normalizedError)
      throw createCerebroErrorFromPayload(normalizedError)
    } finally {
      // 即使模块销毁过程中出现异常，也要尽量保证事件监听和 DOM 容器被兜底清空。
      this.loadedModels.clear()
      this.context.eventBus.clear()
      this.container.innerHTML = ''
      this.setState('disposed')
    }
  }

  public get state(): EngineRuntimeState {
    return this.runtimeState
  }

  private async initialize(): Promise<void> {
    this.setState('initializing')
    this.context.diagnosticsManager.recordEvent({
      level: 'info',
      module: 'EngineKernel',
      event: 'engineInitializeStart',
      message: 'Engine kernel initialization started.',
      phase: 'init',
    })

    try {
      await this.lifecycleManager.runPhase('register')
      await this.lifecycleManager.runPhase('init')
      this.modules.viewportManager.sync()
      await this.lifecycleManager.runPhase('start')

      this.context.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'EngineKernel',
        event: 'engineInitialized',
        message: 'Engine kernel initialized successfully.',
        phase: 'start',
      })

      this.setState('running')
    } catch (error) {
      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: CORE_ERROR_CODES.ENGINE_INIT_FAILED,
        level: 'fatal',
        message: 'Failed to initialize engine kernel.',
        module: 'EngineKernel',
        phase: 'init',
        action: 'initialize',
      })

      this.context.diagnosticsManager.recordError(normalizedError)
      this.context.diagnosticsManager.recordEvent({
        level: 'error',
        module: 'EngineKernel',
        event: 'engineInitializeFailed',
        message: 'Engine kernel initialization failed.',
        code: normalizedError.code,
        phase: 'init',
        context: {
          state: this.runtimeState,
        },
      })
      // 初始化失败后的清理不能覆盖主错误，但仍然必须执行，避免留下半初始化状态。
      await this.safeCleanupAfterInitializationFailure()
      this.setState('idle')
      throw createCerebroErrorFromPayload(normalizedError)
    }
  }

  private integrateModel(model: Object3D): void {
    this.modules.objectManager.add(model)
    this.loadedModels.add(model)
    const bounds = this.modules.boundsManager.calculate(model)
    this.modules.lightingManager.adjustToBounds(model, bounds)

    this.context.eventBus.emit('modelBoundsCalculated', {
      box: bounds.box,
      center: bounds.center,
      size: bounds.size,
      maxDim: bounds.maxDim,
    })
  }

  private assertRunning(action: string): void {
    if (this.runtimeState === 'running') {
      return
    }

    const error = new CerebroError({
      code: CORE_ERROR_CODES.ENGINE_INVALID_STATE,
      level: 'error',
      message: `Engine is not ready for "${action}" while state is "${this.runtimeState}".`,
      module: 'EngineKernel',
      phase: 'runtime',
      action,
      context: {
        state: this.runtimeState,
      },
      suggestion: 'Wait for create() to resolve successfully before calling engine APIs.',
    })

    this.context.diagnosticsManager.recordError(error.payload)
    throw error
  }

  private async safeCleanupAfterInitializationFailure(): Promise<void> {
    try {
      await this.lifecycleManager.runPhase('dispose')
    } catch (cleanupError) {
      this.context.diagnosticsManager.recordError({
        code: CORE_ERROR_CODES.ENGINE_CLEANUP_FAILED,
        level: 'error',
        message: 'Failed to cleanup partially initialized engine kernel.',
        module: 'EngineKernel',
        phase: 'dispose',
        action: 'safeCleanupAfterInitializationFailure',
        cause: cleanupError,
        fallbackApplied: true,
        fallbackTarget: 'eventBus.clear/container.innerHTML',
      })
    } finally {
      this.context.eventBus.clear()
      this.container.innerHTML = ''
    }
  }

  private setState(state: EngineRuntimeState): void {
    this.runtimeState = state
    this.context.diagnosticsManager.setEngineState(state)
  }
}

function resolveContainer(container: EngineContainer): HTMLElement {
  if (typeof container !== 'string') {
    return container
  }

  const element = document.getElementById(container)

  if (!element) {
    throw new CerebroError({
      code: CORE_ERROR_CODES.CONTAINER_NOT_FOUND,
      level: 'fatal',
      message: `Specified DOM container not found: ${container}`,
      module: 'EngineKernel',
      phase: 'init',
      action: 'resolveContainer',
      context: { container },
    })
  }

  return element
}
