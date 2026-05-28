import type { SceneSerializationSnapshot } from '../scene/serialization'

export type ExportArtifactKind = 'scene-json'

export interface ExportArtifact {
  kind: ExportArtifactKind
  filename: string
  mimeType: string
  text: string
  bytes: Uint8Array
  createdAt: number
}

export interface SceneJsonExportOptions {
  filename?: string
  pretty?: boolean
  createdAt?: number
}

export interface ExporterState {
  supportedKinds: ExportArtifactKind[]
  lastExport: {
    kind: ExportArtifactKind
    filename: string
    mimeType: string
    byteLength: number
    createdAt: number
  } | null
}

export interface SceneExportSource {
  serializeScene(): SceneSerializationSnapshot
}
