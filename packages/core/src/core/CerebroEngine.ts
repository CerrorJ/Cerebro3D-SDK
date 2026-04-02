import type { EngineOptions } from '../config/types'
import type { DiagnosticsSnapshot } from '../diagnostics/types'
import { EngineKernel } from './EngineKernel'
import type { EngineContainer, EngineRuntimeState } from './types'

export class CerebroEngine {
  private constructor(private readonly kernel: EngineKernel) {}

  public static async create(
    container: EngineContainer,
    options: EngineOptions = {}
  ): Promise<CerebroEngine> {
    const kernel = await EngineKernel.create(container, options)
    return new CerebroEngine(kernel)
  }

  public async loadLocalModel(file: File): Promise<void> {
    await this.kernel.loadLocalModel(file)
  }

  public async loadModelFromURL(url: string): Promise<void> {
    await this.kernel.loadModelFromURL(url)
  }

  public setGridVisible(visible: boolean): void {
    this.kernel.setGridVisible(visible)
  }

  public getDiagnosticsSnapshot(): DiagnosticsSnapshot {
    return this.kernel.getDiagnosticsSnapshot()
  }

  public get state(): EngineRuntimeState {
    return this.kernel.getState()
  }

  public async dispose(): Promise<void> {
    await this.kernel.dispose()
  }
}
