<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/brand/cerebro3d-sdk-lockup-on-dark.svg">
    <img src="./docs/assets/brand/cerebro3d-sdk-lockup.svg" alt="Cerebro3D SDK" width="400">
  </picture>
</p>

<p align="center"><strong>A web 3D SDK for product teams: one entry point to load, explore, measure and annotate 3D models.</strong></p>

<p align="center"><a href="./README.md">简体中文</a> | English</p>

---

## What is Cerebro3D SDK

Cerebro3D SDK is a browser 3D foundation built on Three.js. It wraps scenes, rendering, cameras, interaction and asset loading behind a single entry point, `CerebroEngine`, so developers who don't know Three.js can put an interactive 3D view on a page in a few lines, then adopt more advanced rendering as they need it.

## Highlights

- **One entry point, stable API**: every capability is reached through facades on `CerebroEngine`, such as `engine.assets`, `engine.camera`, `engine.selection` and `engine.measurements`. Internals can evolve without breaking application code.
- **Works out of the box**: loaded models are automatically lit and framed; orbit controls, grid and axes helpers are built in.
- **WebGL and WebGPU**: the render backend is chosen by strategy, falls back when unsupported, and exposes a capability matrix.
- **Application tools included**: click to select and highlight, material and texture overrides, distance measurement, world and object labels, overlays, transform gizmo, animation playback and sequences.
- **Observable and diagnosable**: unified error codes (`CerebroError`), typed events, diagnostic snapshots and performance stats.
- **Safe lifecycle**: `dispose()` releases rendering resources, removes only the canvas it created and keeps the host DOM, so it fits component mount, unmount and route changes.
- **Framework-agnostic**: ships as ESM with TypeScript declarations; use it from plain TypeScript or inside frameworks such as Vue.

## Quick start

From the SDK repository root, build the package with Node.js 22.12+ and pnpm 10.23.0. Copy the resulting `packages/core/cerebro3d-core-1.0.0.tgz` into your application directory.

```sh
pnpm install --frozen-lockfile
pnpm -C packages/core pack
```

Run `pnpm add ./cerebro3d-core-1.0.0.tgz` from the application directory and serve your model at `/models/factory.glb`.

```ts
import { CerebroEngine } from '@cerebro3d/core'

const container = document.querySelector<HTMLElement>('#viewer')!
const engine = await CerebroEngine.create(container, {
  renderer: { backend: 'auto' },
})

// Load a model: automatically lit and framed
await engine.assets.loadModelFromURL('/models/factory.glb')

// Clicking a part selects and highlights it; react to selection changes
engine.events.on('selectionChanged', (selection) => {
  console.log('Selected part:', selection?.name)
})

// Application tools: measure between two points, add a world-space label
engine.measurements.measureDistanceBetweenPoints([0, 0, 0], [2, 0, 0])
engine.annotations.addWorldLabel('Inlet', [0, 1.5, 0])
```

Give the container an explicit size and import from the package root, `@cerebro3d/core`. Call and await `engine.dispose()` when the component unmounts or the route changes.

## Capabilities

| Area | Capabilities |
| --- | --- |
| Scene and assets | Model loading (URL / local file), asset cache, scene tree summary, scene JSON snapshot export |
| Camera and interaction | Orbit controls, hover / click / double-click picking, selection, highlight, transform gizmo |
| Visuals | Lighting and environment, materials and textures, shadows, post-processing, animation and sequences |
| Application tools | Distance measurement, world / object labels, overlays, inspector |
| Diagnostics and performance | Error codes, event bus, diagnostic snapshots, performance stats, debug panel |
| Advanced (preview) | WebGPU compute, TSL node materials, WebGPU post-processing, physics, WebXR |

## Supported model formats

`glTF` / `GLB`, `FBX`, `OBJ`, `STL`, `PLY`, `DAE`, `3MF`, `VTK`.

glTF supports Draco compression, with optional KTX2 textures and Meshopt decoding (the application hosts the decoder files).

## Runtime

- Modern desktop browsers: Chrome, Edge, Firefox, and WebKit-based Safari.
- WebGL by default; WebGPU where the browser and GPU support it.
- Requires a browser DOM; server-side rendering is not supported.

## Current version

`1.0.0`: formal release with a stable root `CerebroEngine` API and versioned scene JSON snapshot contract. Advanced capabilities (WebGPU, compute, TSL, physics and WebXR) depend on browser and hardware runtime support; see [RELEASE_NOTES.md](./RELEASE_NOTES.md) for physical XR headset, multi-GPU WebGPU and Apple-device Safari boundaries.

## Learn more

- [Public API and scene snapshot contract](./docs/api/compatibility-contract.md)
- [Runtime provider examples (GPU / TSL / XR)](./docs/api/runtime-providers.md)
- [Integration and migration guide](./docs/zh/stable-migration-guide.md) (Chinese)
- [Documentation index](./docs/en/README.md)

## License

[MIT](./LICENSE)
