import type { DiagnosticContext } from '../diagnostics/types'

/**
 * 当前支持的模型文件扩展名。
 */
export const SUPPORTED_MODEL_EXTENSIONS = [
  'gltf',
  'glb',
  'fbx',
  'obj',
  'stl',
  'ply',
  'dae',
  '3mf',
  'vtk',
] as const

export type SupportedModelExtension = (typeof SUPPORTED_MODEL_EXTENSIONS)[number]

/**
 * 模型加载请求上下文。
 * 会随诊断事件或错误一并写出，方便定位资源来源。
 */
export interface ModelLoadRequestContext extends DiagnosticContext {
  extension: string
  fileName?: string
  url?: string
}
