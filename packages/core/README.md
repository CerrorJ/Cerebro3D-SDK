# @cerebro3d/core

Three.js-based 3D SDK with a single `CerebroEngine` facade. This package is
released as **1.0.0** with a root-exported public API and versioned scene
snapshot schema (revision 1).

## Usage

The package ships ESM JavaScript and TypeScript declarations. Use it in a modern
browser application with a bundler. Give the viewer container an explicit size.

```ts
import { CerebroEngine } from '@cerebro3d/core'

const container = document.querySelector<HTMLElement>('#viewer')!
const engine = await CerebroEngine.create(container, {
  renderer: { backend: 'webgl' },
})

await engine.assets.loadModelFromURL('/models/example.glb')

// Await cleanup when the component unmounts or the route changes.
await engine.dispose()
```

Use only the package root exports. Internal managers are implementation details.
Creation requires a browser DOM and a supported graphics context; the SDK is not
a server-side renderer. `auto` currently prefers WebGL. Explicit WebGPU requests
depend on browser and adapter capabilities.

WebGPU, compute, TSL, PostFX, physics providers, and XR depend on browser and
hardware runtime support. Software and single-GPU validation do not establish
physical XR headset, multi-GPU, or physical Apple-device Safari compatibility.
KTX2 and Meshopt require decoder assets configured by the application. Scene
JSON is a diagnostic snapshot, not a full lossless scene archive or an import
format.

## Development

From the repository root, with Node.js 22.12+ and pnpm 10.23.0:

```sh
pnpm install --frozen-lockfile
pnpm build:core
pnpm dev
pnpm check:release
```

After changing core source while the playground is running, rebuild with
`pnpm build:core` to refresh its package entry.

The release check builds and installs the actual tarball in a separate temporary
application, checks public declarations, and builds that consumer. Use
`pnpm check:release --browser` to also run the existing six browser smoke suites.
These suites allow documented capability blocks; they do not certify all
advanced features for stable use.

See the [release readiness plan](https://github.com/CerrorJ/Cerebro3D-SDK/blob/main/docs/zh/stable-release-plan.md)
for the remaining stable-release gates.
