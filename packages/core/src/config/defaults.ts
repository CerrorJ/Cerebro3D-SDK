import type { EngineConfig } from './types'

/**
 * SDK 默认配置。
 * 作为所有引擎实例的基础配置，再由业务侧传入项做增量覆盖。
 */
export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  dracoPath: '/draco/gltf/',
  ktx2TranscoderPath: null,
  meshoptDecoder: null,
  renderer: {
    backend: 'auto',
    antialias: true,
    pixelRatio: 'auto',
    clearColor: 0x1a1a1a,
  },
  camera: {
    fov: 75,
    near: 0.1,
    far: 2000,
    position: [5, 5, 5],
  },
  controls: {
    enabled: true,
    enableDamping: true,
    dampingFactor: 0.05,
    screenSpacePanning: true,
  },
  diagnostics: {
    enabled: true,
    logLevel: 'info',
    maxStoredEvents: 100,
    maxStoredErrors: 50,
  },
  features: {
    environment: {
      enabled: true,
    },
    postprocessing: {
      enabled: true,
    },
    shadow: {
      enabled: true,
    },
    webgpuPostfx: {
      enabled: true,
    },
    xr: {
      enabled: true,
    },
    physics: {
      enabled: true,
    },
  },
}
