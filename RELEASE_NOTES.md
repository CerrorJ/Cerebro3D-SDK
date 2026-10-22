# Cerebro3D SDK 1.0.0-alpha.0

## Unreleased release-engineering hardening (2026-10-22)

- Ship compiled ESM and declarations, build on pack, and include package usage documentation and license.
- Verify the actual tarball in an isolated consumer with strict type checking, production build, ESM import, and export-boundary checks.
- Update Vite from beta to stable 8.3.5 and refresh affected Vue, Vitest, and transitive dependencies.
- Add `pnpm check:release [--browser|--full]`, source-bound JSON evidence, a fail-closed stable-readiness gate, and Windows / Node 22–24 plus cross-browser CI definitions.
- Record the public API and versioned scene snapshot contract; detach nested snapshots and safely handle cyclic values and prototype-sensitive keys.
- Guard the actual Three 3MF loader with bounded archive and DEFLATE validation, including malformed/expanded-size regressions.
- Verify all model formats and Draco/Meshopt/KTX2 with real browser resources, plus official skeletal/transform/PBR samples and failed-load recovery.
- Fix cloned UUID animation tracks, ancestor-owned animation controls, skeleton texture disposal, stale cache ownership, and asynchronous engine cleanup races.
- Make Compute, Physics, TSL, PostFX and XR cleanup continue after callback failures and reject late activation after disposal; pair native GPU validation scopes on errors.
- Connect native WebGL XR sessions to Three projection layers, per-view scene rendering and the SDK frame loop. Ship setup/end race isolation in the SDK; consumers do not need a Three patch. Physical headset coverage remains pending.
- Verify native WebGPU compute readback, four-pass PostFX output, real Three TSL pixels, pipeline reuse, and a synthetic 203,522-triangle render/release baseline.
- Exercise the installed tarball in native TS and mounted Vue consumers across Chrome, Edge, Firefox and WebKit, including repeated create/load/clear/dispose cycles.
- Complete a real 30-minute native WebGPU soak with 357 resource/frame samples and 29 repeated Physics/Compute/PostFX/TSL checks; keep physical-device and RC evidence separate.
- Retain partial release reports, browser progress, actual software-renderer pixels and process-exit diagnostics so interrupted CI cannot inherit an earlier passing report.
- Gate stable publication on software, physical XR/second-GPU, remote CI and RC validation of the frozen final candidate. The current package remains alpha; see the [full stable-release plan](./docs/zh/stable-release-plan.md) for progress, candidate preparation and remaining estimates.

`1.0.0-alpha.0` is the first alpha release candidate for the Cerebro3D SDK. It is intended for integration testing, dogfood workflows, and validating the public facade shape before a stable 1.0 release.

## Included

- Core engine facade for scene, camera, controls, materials, textures, animation, measurements, annotations, overlays, inspector, performance, debug, exporters, TSL, compute, WebGPU PostFX, XR, and physics.
- Scene JSON export with object tree summaries and alpha `platformState` snapshots for measurements, annotations, overlays, textures, asset cache, asset pipeline, inspector, and performance.
- Model loading coverage for `gltf`, `glb`, `fbx`, `obj`, `stl`, `ply`, `dae`, `3mf`, and `vtk`.
- GLTF Draco, optional KTX2 transcoder, and optional Meshopt decoder configuration.
- Provider browser smoke and Phase G hardening automation runners for alpha validation paths.
- Playground automation bridge for browser-level smoke testing and provider result coverage.

## Alpha Boundaries

- Scene JSON revision 1 has an explicit schema discriminator and inspection snapshot contract; it does not reconstruct complete scenes.
- KTX2 and Meshopt have real fixture coverage; consuming apps must still host the decoder/transcoder assets they configure.
- WebGPU, XR, compute, and provider-backed paths may report expected-blocked results depending on browser/runtime capability.
- WebKit automation does not certify Safari on physical Apple devices. Performance observations apply to their recorded scenes and hardware.

## Recommended Release Checks

- `pnpm --filter @cerebro3d/core run typecheck`
- `pnpm --filter @cerebro3d/core run test`
- `pnpm -C apps/playground run smoke:provider-browser:selftest`
- `pnpm -C apps/playground run smoke:model-loader-extension:selftest`
- `pnpm --filter playground run build`
- Phase G browser selftests and serve-mode smokes as runtime availability allows.
