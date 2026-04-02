import type { SupportedModelExtension } from '../assets/types'
import type { EngineEventMap } from '../events/event-map'
import type { EventHandler, EventKey } from '../events/event-types'
import type { ViewportState } from '../render/types'

/**
 * 资源门面。
 */
export interface AssetFacade {
  /**
   * 加载本地模型文件。
   */
  loadLocalModel(file: File): Promise<void>

  /**
   * 从远程地址加载模型。
   */
  loadModelFromURL(
    url: string,
    extension?: SupportedModelExtension
  ): Promise<void>

  /**
   * 清理当前已加载模型及其关联资源。
   */
  clear(): void
}

/**
 * 辅助对象门面。
 */
export interface HelperFacade {
  /**
   * 控制默认网格辅助线是否可见。
   */
  setGridVisible(visible: boolean): void

  /**
   * 控制默认坐标轴辅助线是否可见。
   */
  setAxesVisible(visible: boolean): void
}

/**
 * 相机状态快照。
 */
export interface CameraState {
  position: [number, number, number]
  aspect: number
  fov: number
  near: number
  far: number
}

/**
 * 相机门面。
 */
export interface CameraFacade {
  /**
   * 当前相机状态快照。
   */
  readonly state: Readonly<CameraState>
}

/**
 * 渲染门面。
 */
export interface RenderFacade {
  /**
   * 当前渲染画布元素。
   */
  readonly canvas: HTMLCanvasElement

  /**
   * 当前视口状态快照。
   */
  readonly viewport: Readonly<ViewportState>

  /**
   * 手动同步容器尺寸与像素比。
   */
  resize(): void
}

/**
 * 事件门面。
 */
export interface EventFacade {
  /**
   * 订阅引擎事件。
   * 返回一个取消订阅函数。
   */
  on<TEventKey extends EventKey<EngineEventMap>>(
    event: TEventKey,
    handler: EventHandler<EngineEventMap, TEventKey>
  ): () => void

  /**
   * 取消订阅引擎事件。
   */
  off<TEventKey extends EventKey<EngineEventMap>>(
    event: TEventKey,
    handler: EventHandler<EngineEventMap, TEventKey>
  ): void
}
