import type { EngineOptions } from '../config/types'
import type { DiagnosticsFacade, DiagnosticsSnapshot } from '../diagnostics/types'
import { SDK_VERSION } from './constants'
import { EngineKernel } from './EngineKernel'
import type { EngineContainer, EngineRuntimeState } from './types'
import type { SupportedModelExtension } from '../assets/types'
import type { EventHandler, EventKey } from '../events/event-types'
import type { EngineEventMap } from '../events/event-map'
import type {
  AssetFacade,
  CameraFacade,
  EventFacade,
  HelperFacade,
  RenderFacade,
} from './facades'

/**
 * `packages/core` 提供给业务侧的主入口。
 * 对外只暴露稳定能力，内部模块协作细节统一收敛到 `EngineKernel`。
 */
export class CerebroEngine {
  /**
   * 资源相关稳定门面。
   */
  public readonly assets: AssetFacade = {
    loadLocalModel: async (file: File): Promise<void> => this.loadLocalModel(file),
    loadModelFromURL: async (
      url: string,
      extension?: SupportedModelExtension
    ): Promise<void> => this.loadModelFromURL(url, extension),
    clear: (): void => this.clearModels(),
  }

  /**
   * 辅助对象相关稳定门面。
   */
  public readonly helpers: HelperFacade = {
    setGridVisible: (visible: boolean): void => this.setGridVisible(visible),
    setAxesVisible: (visible: boolean): void => this.setAxesVisible(visible),
  }

  /**
   * 相机相关稳定门面。
   */
  public readonly camera: CameraFacade

  /**
   * 渲染相关稳定门面。
   */
  public readonly render: RenderFacade

  /**
   * 事件相关稳定门面。
   */
  public readonly events: EventFacade = {
    on: <TEventKey extends EventKey<EngineEventMap>>(
      event: TEventKey,
      handler: EventHandler<EngineEventMap, TEventKey>
    ): (() => void) => this.on(event, handler),
    off: <TEventKey extends EventKey<EngineEventMap>>(
      event: TEventKey,
      handler: EventHandler<EngineEventMap, TEventKey>
    ): void => this.off(event, handler),
  }

  /**
   * 提供统一诊断入口，便于业务侧或平台侧在不感知内部模块的前提下读取运行快照。
   */
  public readonly diagnostics: DiagnosticsFacade = {
    getSnapshot: (): DiagnosticsSnapshot => this.kernel.getDiagnosticsSnapshot(),
  }

  private constructor(private readonly kernel: EngineKernel) {
    this.camera = {
      get state() {
        return kernel.getCameraState()
      },
    }

    this.render = {
      get canvas(): HTMLCanvasElement {
        return kernel.getCanvasElement()
      },
      get viewport() {
        return kernel.getViewportState()
      },
      resize: (): void => this.resize(),
    }
  }

  /**
   * 创建引擎实例并完成初始化。
   * 初始化失败时会抛出标准化错误，调用方不需要再手动执行 `init()`。
   */
  public static async create(
    container: EngineContainer,
    options: EngineOptions = {}
  ): Promise<CerebroEngine> {
    const kernel = await EngineKernel.create(container, options)
    return new CerebroEngine(kernel)
  }

  /**
   * 加载业务侧选择的本地模型文件。
   */
  public async loadLocalModel(file: File): Promise<void> {
    await this.kernel.loadLocalModel(file)
  }

  /**
   * 从远程地址加载模型资源。
   */
  public async loadModelFromURL(
    url: string,
    extension?: SupportedModelExtension
  ): Promise<void> {
    await this.kernel.loadModelFromURL(url, extension)
  }

  /**
   * 控制默认网格辅助线是否可见。
   */
  public setGridVisible(visible: boolean): void {
    this.kernel.setGridVisible(visible)
  }

  /**
   * 控制默认坐标轴辅助线是否可见。
   */
  public setAxesVisible(visible: boolean): void {
    this.kernel.setAxesVisible(visible)
  }

  /**
   * 手动同步容器尺寸与像素比。
   * 适用于宿主侧完成布局变化后主动触发一次视口刷新。
   */
  public resize(): void {
    this.kernel.resize()
  }

  /**
   * 清理当前已加载的模型对象及其关联 GPU/材质资源。
   * 默认灯光、辅助线和渲染器本身不会被销毁。
   */
  public clearModels(): void {
    this.kernel.clearModels()
  }

  /**
   * 订阅引擎事件。
   * 返回一个取消订阅函数，便于宿主侧在组件卸载时直接清理。
   */
  public on<TEventKey extends EventKey<EngineEventMap>>(
    event: TEventKey,
    handler: EventHandler<EngineEventMap, TEventKey>
  ): () => void {
    return this.kernel.on(event, handler)
  }

  /**
   * 取消订阅引擎事件。
   */
  public off<TEventKey extends EventKey<EngineEventMap>>(
    event: TEventKey,
    handler: EventHandler<EngineEventMap, TEventKey>
  ): void {
    this.kernel.off(event, handler)
  }

  /**
   * 兼容性诊断入口。
   * 如果业务侧不希望依赖 `diagnostics` 门面，可以直接调用这个方法。
   */
  public getDiagnosticsSnapshot(): DiagnosticsSnapshot {
    return this.kernel.getDiagnosticsSnapshot()
  }

  /**
   * 当前 SDK 版本号。
   */
  public get version(): string {
    return SDK_VERSION
  }

  /**
   * 当前引擎运行状态。
   */
  public get state(): EngineRuntimeState {
    return this.kernel.state
  }

  /**
   * 释放引擎及其内部模块占用的资源。
   * 组件卸载、路由切换或容器销毁前应调用该方法。
   */
  public async dispose(): Promise<void> {
    await this.kernel.dispose()
  }
}
