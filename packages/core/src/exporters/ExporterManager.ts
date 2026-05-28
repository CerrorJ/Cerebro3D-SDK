import type {
  ExportArtifact,
  ExportArtifactKind,
  ExporterState,
  SceneExportSource,
  SceneJsonExportOptions,
} from './types'

const SCENE_JSON_MIME_TYPE = 'application/vnd.cerebro3d.scene+json'

export class ExporterManager {
  private lastExport: ExporterState['lastExport'] = null
  private readonly textEncoder = new TextEncoder()

  constructor(private readonly source: SceneExportSource) {}

  public get state(): ExporterState {
    return {
      supportedKinds: ['scene-json'],
      lastExport: this.lastExport ? { ...this.lastExport } : null,
    }
  }

  public exportSceneJson(options: SceneJsonExportOptions = {}): ExportArtifact {
    const createdAt = options.createdAt ?? Date.now()
    const filename = options.filename?.trim() || 'scene.cerebro3d.json'
    const snapshot = this.source.serializeScene()
    const text = JSON.stringify(snapshot, null, options.pretty === false ? 0 : 2)
    const bytes = this.textEncoder.encode(text)
    const artifact: ExportArtifact = {
      kind: 'scene-json',
      filename,
      mimeType: SCENE_JSON_MIME_TYPE,
      text,
      bytes,
      createdAt,
    }

    this.lastExport = {
      kind: artifact.kind,
      filename: artifact.filename,
      mimeType: artifact.mimeType,
      byteLength: artifact.bytes.byteLength,
      createdAt: artifact.createdAt,
    }

    return {
      ...artifact,
      bytes: new Uint8Array(artifact.bytes),
    }
  }

  public supports(kind: ExportArtifactKind): boolean {
    return kind === 'scene-json'
  }

  public dispose(): void {
    this.lastExport = null
  }
}
