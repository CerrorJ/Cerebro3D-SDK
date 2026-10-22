/**
 * 引擎挂载容器。
 * 可以直接传入容器元素，也可以传入能解析到容器的选择器字符串。
 */
export type EngineContainer = string | HTMLElement

/**
 * 引擎运行时状态。
 * 用于表示从创建到释放期间的主状态机阶段。
 */
export type EngineRuntimeState =
  | 'idle'
  | 'initializing'
  | 'running'
  | 'disposing'
  | 'disposed'
