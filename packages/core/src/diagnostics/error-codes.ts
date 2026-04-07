/**
 * Core 模块错误码。
 */
export const CORE_ERROR_CODES = {
  CONTAINER_NOT_FOUND: 'C3D-CORE-001',
  ENGINE_INIT_FAILED: 'C3D-CORE-002',
  ENGINE_ALREADY_DISPOSED: 'C3D-CORE-003',
  ENGINE_CLEANUP_FAILED: 'C3D-CORE-004',
  ENGINE_INVALID_STATE: 'C3D-CORE-005',
  ENGINE_DISPOSE_FAILED: 'C3D-CORE-006',
} as const

/**
 * 生命周期调度相关错误码。
 */
export const LIFECYCLE_ERROR_CODES = {
  HOOK_FAILED: 'C3D-LIFECYCLE-001',
} as const

/**
 * 渲染链路相关错误码。
 */
export const RENDER_ERROR_CODES = {
  RENDERER_CREATE_FAILED: 'C3D-RENDER-001',
  RENDER_LOOP_FAILED: 'C3D-RENDER-002',
  RENDERER_NOT_READY: 'C3D-RENDER-003',
} as const

/**
 * 交互控制相关错误码。
 */
export const CONTROL_ERROR_CODES = {
  CONTROLS_NOT_READY: 'C3D-CONTROL-001',
} as const

/**
 * 资源加载相关错误码。
 */
export const ASSET_ERROR_CODES = {
  LOAD_FAILED: 'C3D-ASSET-001',
  PARSE_FAILED: 'C3D-ASSET-002',
  UNSUPPORTED_FORMAT: 'C3D-ASSET-003',
} as const

/**
 * 事件系统相关错误码。
 */
export const EVENT_ERROR_CODES = {
  LISTENER_FAILED: 'C3D-EVENT-001',
} as const

/**
 * 纹理相关错误码。
 */
export const TEXTURE_ERROR_CODES = {
  LOAD_FAILED: 'C3D-TEXTURE-001',
} as const

/**
 * 环境资源相关错误码。
 */
export const ENVIRONMENT_ERROR_CODES = {
  LOAD_FAILED: 'C3D-ENVIRONMENT-001',
  PMREM_FAILED: 'C3D-ENVIRONMENT-002',
} as const
