export interface PerformanceRenderInfoSnapshot {
  calls: number | null
  triangles: number | null
  points: number | null
  lines: number | null
  geometries: number | null
  textures: number | null
}

export interface PerformanceProfilerState {
  frameCount: number
  renderedFrameCount: number
  lastDeltaSeconds: number | null
  averageDeltaSeconds: number | null
  estimatedFps: number | null
  lastFrameAt: number | null
  lastRenderAt: number | null
  renderInfo: PerformanceRenderInfoSnapshot
}
