import type { Ref } from 'vue'
import type { ExportArtifact, SceneSerializationSnapshot } from '@cerebro3d/core'
import {
  createPhaseEDogfoodReportFileName,
  serializePhaseEDogfoodReport,
  type PhaseEDogfoodReportFormat,
  type PhaseEDogfoodReportSnapshot,
} from './phase-e-report'

export interface PlaygroundReportActionDependencies {
  statusMessage: Ref<string>
  getReportSnapshot: () => PhaseEDogfoodReportSnapshot
  createSceneExportArtifact: () => ExportArtifact | null
}

export function createPlaygroundReportActions(deps: PlaygroundReportActionDependencies) {
  return {
    copyPhaseEDogfoodReport: (format: PhaseEDogfoodReportFormat) =>
      copyPhaseEDogfoodReport(deps, format),
    downloadPhaseEDogfoodReport: (format: PhaseEDogfoodReportFormat) =>
      downloadPhaseEDogfoodReport(deps, format),
    downloadSceneSerializationSnapshot: () =>
      downloadSceneSerializationSnapshot(deps),
  }
}

async function copyPhaseEDogfoodReport(
  deps: PlaygroundReportActionDependencies,
  format: PhaseEDogfoodReportFormat
): Promise<void> {
  if (!navigator.clipboard) {
    deps.statusMessage.value = 'Clipboard API is not available in this browser context'
    return
  }

  const payload = serializePhaseEDogfoodReport(deps.getReportSnapshot(), format)

  await navigator.clipboard.writeText(payload.content)
  deps.statusMessage.value = resolveReportActionStatus('Copied', format)
}

function downloadPhaseEDogfoodReport(
  deps: PlaygroundReportActionDependencies,
  format: PhaseEDogfoodReportFormat
): void {
  const snapshot = deps.getReportSnapshot()
  const payload = serializePhaseEDogfoodReport(snapshot, format)

  downloadTextArtifact(
    payload.content,
    createPhaseEDogfoodReportFileName(snapshot.generatedAt, format),
    payload.contentType
  )
  deps.statusMessage.value = resolveReportActionStatus('Downloaded', format)
}

function downloadSceneSerializationSnapshot(
  deps: PlaygroundReportActionDependencies
): void {
  const artifact = deps.createSceneExportArtifact()

  if (!artifact) {
    deps.statusMessage.value = 'Engine is not ready yet'
    return
  }

  const snapshot = JSON.parse(artifact.text) as SceneSerializationSnapshot

  downloadTextArtifact(artifact.text, artifact.filename, artifact.mimeType)
  deps.statusMessage.value = `Downloaded scene export JSON (${snapshot.summary.totalObjects} objects / ${artifact.bytes.byteLength} bytes)`
}

function downloadTextArtifact(content: string, filename: string, contentType: string): void {
  const blob = new Blob([content], { type: contentType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function resolveReportActionStatus(action: 'Copied' | 'Downloaded', format: PhaseEDogfoodReportFormat): string {
  if (format === 'json') {
    return `${action} Phase E dogfood report JSON`
  }

  if (format === 'markdown') {
    return `${action} Phase E dogfood report markdown`
  }

  return `${action} Phase E dogfood report summary`
}
