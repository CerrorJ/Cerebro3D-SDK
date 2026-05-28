# Cerebro3D SDK 1.0.0-alpha.0

`1.0.0-alpha.0` is the first alpha release candidate for the Cerebro3D SDK. It is intended for integration testing, dogfood workflows, and validating the public facade shape before a stable 1.0 release.

## Included

- Core engine facade for scene, camera, controls, materials, textures, animation, measurements, annotations, overlays, inspector, performance, debug, exporters, TSL, compute, WebGPU PostFX, XR, and physics.
- Scene JSON export with object tree summaries and alpha `platformState` snapshots for measurements, annotations, overlays, textures, asset cache, asset pipeline, inspector, and performance.
- Model loading coverage for `gltf`, `glb`, `fbx`, `obj`, `stl`, `ply`, `dae`, `3mf`, and `vtk`.
- GLTF Draco, optional KTX2 transcoder, and optional Meshopt decoder configuration.
- Provider browser smoke and Phase G hardening automation runners for alpha validation paths.
- Playground automation bridge for browser-level smoke testing and provider result coverage.

## Alpha Boundaries

- Scene JSON `platformState` is an alpha schema and may change before stable 1.0.
- KTX2 and Meshopt support are configuration-ready; release validation still depends on supplying real transcoder and decoder assets in the consuming app.
- WebGPU, XR, compute, and provider-backed paths may report expected-blocked results depending on browser/runtime capability.
- Chunk size optimization is not part of this alpha gate.

## Recommended Release Checks

- `pnpm --filter @cerebro3d/core run typecheck`
- `pnpm --filter @cerebro3d/core run test`
- `pnpm -C apps/playground run smoke:provider-browser:selftest`
- `pnpm -C apps/playground run smoke:model-loader-extension:selftest`
- `pnpm --filter playground run build`
- Phase G browser selftests and serve-mode smokes as runtime availability allows.
