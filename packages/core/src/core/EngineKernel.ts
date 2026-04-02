import { ModelLoaderManager } from '../assets/ModelLoaderManager'
import { CameraFitManager } from '../camera/CameraFitManager'
import { CameraManager } from '../camera/CameraManager'
import { ConfigManager } from '../config/ConfigManager'
import type { EngineOptions } from '../config/types'
import { ControlsManager } from '../controls/ControlsManager'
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
import { HelperManager } from '../helpers/HelperManager'
import { LifecycleManager } from '../lifecycle/LifecycleManager'
import { LightingManager } from '../lighting/LightingManager'
import { BoundsManager } from '../scene/BoundsManager'
import { ObjectManager } from '../scene/ObjectManager'
import { SceneManager } from '../scene/SceneManager'
import { RenderLoopManager } from '../render/RenderLoopManager'
import { RendererManager } from '../render/RendererManager'
import { ViewportManager } from '../render/ViewportManager'
import type { EngineContainer, EngineRuntimeState } from './types'

export class EngineKernel {
  private readonly configManager: ConfigManager
  private readonly eventBus: EventBus
  private readonly diagnosticsManager: DiagnosticsManager
  private readonly lifecycleManager: LifecycleManager

  private readonly sceneManager: SceneManager
  private readonly objectManager: ObjectManager
  private readonly boundsManager: BoundsManager

  private readonly rendererManager: RendererManager
  private readonly viewportManager: ViewportManager
  private readonly cameraManager: CameraManager
  private readonly controlsManager: ControlsManager
  private readonly cameraFitManager: CameraFitManager
  private readonly renderLoopManager: RenderLoopManager

  private readonly lightingManager: LightingManager
  private readonly helperManager: HelperManager
  private readonly modelLoaderManager: ModelLoaderManager

  private state: EngineRuntimeState = 'idle'

  private constructor(private readonly container: HTMLElement, options: EngineOptions) {
    this.configManager = new ConfigManager(options)
    this.eventBus = new EventBus()
    this.diagnosticsManager = new DiagnosticsManager(
      new Logger(this.configManager.diagnostics.logLevel),
      {
        enabled: this.configManager.diagnostics.enabled,
        maxStoredErrors: this.configManager.diagnostics.maxStoredErrors,
        maxStoredEvents: this.configManager.diagnostics.maxStoredEvents,
      }
    )
    this.lifecycleManager = new LifecycleManager()

    this.sceneManager = new SceneManager(this.configManager)
    this.objectManager = new ObjectManager(this.sceneManager)
    this.boundsManager = new BoundsManager()

    this.rendererManager = new RendererManager(
      this.container,
      this.configManager,
      this.diagnosticsManager
    )
    this.viewportManager = new ViewportManager(
      this.container,
      this.configManager,
      this.rendererManager,
      this.eventBus
    )
    this.cameraManager = new CameraManager(
      this.container,
      this.configManager,
      this.eventBus
    )
    this.controlsManager = new ControlsManager(
      this.cameraManager,
      this.rendererManager,
      this.configManager,
      this.eventBus
    )
    this.cameraFitManager = new CameraFitManager(
      this.cameraManager,
      this.controlsManager,
      this.eventBus
    )
    this.renderLoopManager = new RenderLoopManager(
      this.rendererManager,
      this.eventBus,
      this.sceneManager.instance,
      this.cameraManager.instance
    )

    this.lightingManager = new LightingManager(this.sceneManager.instance)
    this.helperManager = new HelperManager(this.sceneManager.instance)
    this.modelLoaderManager = new ModelLoaderManager(
      this.configManager,
      this.eventBus,
      this.diagnosticsManager
    )

    this.registerLifecycle()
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
    const model = await this.modelLoaderManager.loadFromFile(file)
    this.integrateModel(model)
  }

  public async loadModelFromURL(url: string): Promise<void> {
    const model = await this.modelLoaderManager.loadFromURL(url)
    this.integrateModel(model)
  }

  public setGridVisible(visible: boolean): void {
    this.helperManager.setGridVisible(visible)
  }

  public getDiagnosticsSnapshot(): DiagnosticsSnapshot {
    return this.diagnosticsManager.getSnapshot()
  }

  public async dispose(): Promise<void> {
    if (this.state === 'disposed') {
      this.diagnosticsManager.recordError({
        code: CORE_ERROR_CODES.ENGINE_ALREADY_DISPOSED,
        level: 'warn',
        message: 'Engine kernel has already been disposed.',
        module: 'EngineKernel',
        phase: 'dispose',
        action: 'dispose',
      })
      return
    }

    await this.lifecycleManager.runPhase('dispose')
    this.eventBus.clear()
    this.container.innerHTML = ''
    this.state = 'disposed'
  }

  public getState(): EngineRuntimeState {
    return this.state
  }

  private async initialize(): Promise<void> {
    this.state = 'initializing'

    try {
      await this.lifecycleManager.runPhase('register')
      await this.lifecycleManager.runPhase('init')
      this.viewportManager.sync()
      await this.lifecycleManager.runPhase('start')

      this.diagnosticsManager.recordEvent({
        level: 'info',
        module: 'EngineKernel',
        event: 'engineInitialized',
        message: 'Engine kernel initialized successfully.',
        phase: 'start',
      })

      this.state = 'running'
    } catch (error) {
      const normalizedError = normalizeToCerebroErrorPayload(error, {
        code: CORE_ERROR_CODES.ENGINE_INIT_FAILED,
        level: 'fatal',
        message: 'Failed to initialize engine kernel.',
        module: 'EngineKernel',
        phase: 'init',
        action: 'initialize',
      })

      this.diagnosticsManager.recordError(normalizedError)
      await this.safeCleanupAfterInitializationFailure()
      this.state = 'idle'
      throw createCerebroErrorFromPayload(normalizedError)
    }
  }

  private integrateModel(model: import('three').Object3D): void {
    this.objectManager.add(model)
    const bounds = this.boundsManager.calculate(model)
    this.lightingManager.adjustToBounds(model, bounds)

    this.eventBus.emit('modelBoundsCalculated', {
      box: bounds.box,
      center: bounds.center,
      size: bounds.size,
      maxDim: bounds.maxDim,
    })
  }

  private registerLifecycle(): void {
    this.lifecycleManager.register('scene', this.sceneManager)
    this.lifecycleManager.register('renderer', this.rendererManager)
    this.lifecycleManager.register('viewport', this.viewportManager)
    this.lifecycleManager.register('camera', this.cameraManager)
    this.lifecycleManager.register('controls', this.controlsManager)
    this.lifecycleManager.register('cameraFit', this.cameraFitManager)
    this.lifecycleManager.register('lighting', this.lightingManager)
    this.lifecycleManager.register('helpers', this.helperManager)
    this.lifecycleManager.register('renderLoop', this.renderLoopManager)
    this.lifecycleManager.register('modelLoader', this.modelLoaderManager)
  }

  private async safeCleanupAfterInitializationFailure(): Promise<void> {
    try {
      await this.lifecycleManager.runPhase('dispose')
    } finally {
      this.eventBus.clear()
      this.container.innerHTML = ''
    }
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
