import type { TextureChannel } from '@cerebro3d/core'

function svgDataUrl(markup: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(markup)}`
}

const sampleColorTextureUrl = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <rect width="160" height="160" fill="#1a2433"/>
  <rect x="0" y="0" width="80" height="80" fill="#ffd166"/>
  <rect x="80" y="80" width="80" height="80" fill="#ffd166"/>
  <circle cx="80" cy="80" r="26" fill="#5ec8ff"/>
  <path d="M18 142 L142 18" stroke="#f8fafc" stroke-width="10" stroke-linecap="round"/>
</svg>
`)

const sampleNormalTextureUrl = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <rect width="160" height="160" fill="#7f7fff"/>
  <circle cx="44" cy="48" r="26" fill="#9fb8ff"/>
  <circle cx="116" cy="112" r="30" fill="#6f95ff"/>
  <path d="M24 124 C52 88 94 72 138 40" stroke="#d7f2ff" stroke-width="18" stroke-linecap="round" opacity="0.7"/>
</svg>
`)

const sampleRoughnessTextureUrl = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <defs>
    <linearGradient id="roughness" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f7f7f7"/>
      <stop offset="50%" stop-color="#7f7f7f"/>
      <stop offset="100%" stop-color="#111111"/>
    </linearGradient>
  </defs>
  <rect width="160" height="160" fill="url(#roughness)"/>
  <path d="M0 120 L160 40" stroke="#444444" stroke-width="16" opacity="0.45"/>
  <path d="M0 48 L160 132" stroke="#d9d9d9" stroke-width="12" opacity="0.35"/>
</svg>
`)

const sampleMetalnessTextureUrl = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <rect width="160" height="160" fill="#101010"/>
  <rect x="18" y="18" width="52" height="52" rx="10" fill="#e8e8e8"/>
  <rect x="90" y="26" width="42" height="42" rx="8" fill="#9b9b9b"/>
  <rect x="32" y="96" width="96" height="34" rx="12" fill="#f3f3f3"/>
</svg>
`)

export const textureChannelSamples: Record<TextureChannel, { label: string; url: string }> = {
  'color-map': {
    label: 'color map',
    url: sampleColorTextureUrl,
  },
  'normal-map': {
    label: 'normal map',
    url: sampleNormalTextureUrl,
  },
  'roughness-map': {
    label: 'roughness map',
    url: sampleRoughnessTextureUrl,
  },
  'metalness-map': {
    label: 'metalness map',
    url: sampleMetalnessTextureUrl,
  },
}

export const sampleEnvironmentUrl = svgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512" viewBox="0 0 1024 512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#7bc7ff"/>
      <stop offset="58%" stop-color="#f7d0a3"/>
      <stop offset="100%" stop-color="#28405f"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="512" fill="url(#sky)"/>
  <circle cx="820" cy="118" r="56" fill="#fff3c6" opacity="0.9"/>
  <path d="M0 336 C120 292 220 348 330 324 C472 292 604 374 708 330 C804 288 904 304 1024 348 L1024 512 L0 512 Z" fill="#304764"/>
  <path d="M0 390 C140 360 250 420 382 388 C520 356 652 426 768 396 C878 368 950 376 1024 404 L1024 512 L0 512 Z" fill="#172537" opacity="0.84"/>
</svg>
`)
