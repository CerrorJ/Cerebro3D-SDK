import type { EngineConfig } from './types'

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  dracoPath: '/draco/gltf/',
  renderer: {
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
}
