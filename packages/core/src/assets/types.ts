import type { DiagnosticContext } from '../diagnostics/types'

/**
 * 当前支持的模型文件扩展名。
 */
export type SupportedModelExtension = 'gltf' | 'glb' | 'fbx' | 'obj' | 'stl'

/**
 * 模型加载请求上下文。
 * 会随诊断事件或错误一并写出，方便定位资源来源。
 */
export interface ModelLoadRequestContext extends DiagnosticContext {
  extension: string
  fileName?: string
  url?: string
}
