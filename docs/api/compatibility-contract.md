# Public API and scene snapshot contract

The supported import is `@cerebro3d/core`. Importing implementation paths such as
`@cerebro3d/core/dist/core/EngineKernel` is outside the package export map and the
compatibility contract. Public input, output, configuration, event and provider
types are available from the package root, including the types referenced by
other public declarations.

See [runtime provider examples](runtime-providers.md) for native Compute,
PostFX, Three TSL and WebXR application code and acceptance commands.

## Lifecycle and terminal faults

The engine state sequence includes `idle`, `initializing`, `running`, `disposing`
and `disposed`. Disposal enters `disposing` synchronously, concurrent disposal
calls wait for the same cleanup, and a container cannot host a second engine
while the first is initializing, running or disposing. Container reuse is
allowed after disposal completes; SDK cleanup preserves host-owned DOM.

`renderContextLost` reports the backend and a message. `renderLoopFailed` reports
a message when a running frame fails. Both are terminal for that engine: the
engine begins disposal and the application must create a new engine. They do
not promise automatic restoration of GPU resources. Initialization failure
rejects creation and cleans up the incomplete engine.

Clearing models invalidates model requests already in flight. A model arriving
after that clear is released instead of entering the scene; its load promise
settles normally. Applications that need a distinct cancellation status must
track their own request generation.

## Reviewable API baseline

Run `node scripts/check-api-contract.mjs` from the repository root. The command
emits fresh TypeScript declarations in memory, compares all package-root exports
against `docs/api/public-api.baseline.json`, and rejects SDK-owned types that a
public signature references without exporting them. It checks inferred return
types and the public members of classes. Private implementation members and
comments are excluded.

When changing a public API, review additions, removals, input requirements, output
shapes and literal unions, then run
`node scripts/check-api-contract.mjs --write`. Commit the changed baseline with
the implementation and its compatibility explanation. A baseline update records
a decision; it does not prove a change is backwards compatible. The current
baseline is the candidate contract for the alpha SDK and must still pass the
release acceptance process before a stable release is declared.

For a stable major version, removing or renaming an export or member, adding a
required input, narrowing an accepted input, or changing a persisted field's
meaning requires a breaking-change review. Adding output union variants also
needs review because consumers may use exhaustive switches. A type-compatible
change can still break runtime behavior, so the baseline supplements the
runtime and browser checks.

## Scene JSON revision 1

`SCENE_SERIALIZATION_SCHEMA_VERSION` is the format discriminator. It is
independent of `SDK_VERSION`: consumers should check `schemaVersion` before
interpreting persisted snapshots. The exact TypeScript wire types are
`SceneSerializationSnapshot` and its root-exported dependencies; their field
shapes are included in the API baseline.

The top-level fields are `schemaVersion`, `sdkVersion`, `generatedAt`, `summary`,
`platformState` and `objects`. Time values are numeric timestamps in milliseconds
where supplied by the SDK. `platformState` is `null` when it was not included.
Objects form a recursive hierarchy, with transform tuples, geometry metadata,
material summaries and JSON-safe `userData`. Array order follows scene order;
geometry attribute names are sorted. Snapshot IDs identify runtime objects and
are not guaranteed to survive reloading an asset.

Snapshots are detached values. Mutating their nested measurement points,
annotation or overlay anchors, inspector ID arrays, user data or transforms must
not mutate engine state. Subsequent engine changes must not mutate snapshots
already returned. `packages/core/tests/scene-schema-contract.test.ts` checks the
complete object/material wire shape, JSON round trips and nested isolation for
every platform-state section and measurement variant.

Unsupported user-data values (functions, symbols, bigint, undefined and
non-finite numbers) are omitted. Cyclic edges are omitted, including array
cycles; other supported entries retain their order. Repeated non-cyclic values
are serialized independently. JSON keys such as `__proto__`, `constructor` and
`prototype` remain own data properties and do not alter object prototypes.

This format is an inspection/export snapshot. It contains geometry metadata and
material summaries, rather than mesh vertex buffers, texture pixels, animation
clips, GPU resources or live provider callbacks. There is no scene import or
round-trip reconstruction API in this contract. An application that needs to
restore a scene must retain its source assets and application settings.

Changing required revision-1 fields, their types or their meanings requires an
explicit schema migration and a new discriminator. Optional additive fields
still require compatibility review. Do not infer revision compatibility from
the SDK package version.

## Real Three TSL material factory

Install `three` as a direct application dependency, using the version range
supported by `@cerebro3d/core`, when importing `three/webgpu` or `three/tsl`.
The factory path accepts real Three node materials and integrates their
application, rollback and restoration with the SDK's material scopes:

```ts
import { createThreeTSLProvider } from '@cerebro3d/core'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { color, float, mix } from 'three/tsl'

const provider = createThreeTSLProvider({
  createMaterial() {
    const material = new MeshBasicNodeMaterial()
    material.colorNode = mix(color('#ff0000'), color('#0000ff'), float(0.5))
    return material
  },
})

engine.tsl.registerGraph({
  id: 'purple-surface',
  provider,
  materialBindings: [{ objectName: 'Part' }],
  activate() {},
})
await engine.tsl.activateGraph('purple-surface')
// The active WebGPU renderer compiles the node graph when it renders.
await engine.tsl.deactivateGraph('purple-surface')
```

The factory must return a fresh `NodeMaterial` for each binding and activation.
Ownership of that template transfers to the provider. The material manager
creates and owns renderable clones. The provider releases templates on graph
deactivation, disposal or activation failure; original material identities are
restored. Factory failures roll back earlier bindings. Returning one shared
template to multiple active bindings is rejected. Textures, node uniforms and
other application resources remain under application ownership.

Disposal synchronously prevents new graph registration or activation. It removes
current scene material scopes and claims and releases completed provider
allocations, including templates created before a later factory became pending.
A pending external compile, coordinate, factory or activation hook retains
responsibility for another rollback of any late allocation when it settles.
Provider cleanup must tolerate partially initialized or already released state.
Every asynchronous stage checks that its graph still belongs to the
manager before continuing. A late result cannot activate the graph or apply a
material to a disposed scene. Concurrent deactivation/disposal shares one cleanup.
Cleanup continues after hook failures and preserves the primary activation error.
External promises cannot be forcibly interrupted; applications must let their
provider hooks settle so external allocations can be returned.

Manual and highlight color overrides take priority over a factory's color
expression on the renderable clone. Clearing those scopes restores the template
expression. Custom `fragmentNode`/`outputNode` logic defines its own final output
and may intentionally bypass conventional color/map inputs. Real shader
compilation occurs in the renderer, after factory construction; an activation
result alone does not certify GPU compilation. The browser fixture
`scripts/fixtures/three-tsl-consumer.js` checks actual rendered pixels and
restoration.

`TSLGraphDefinition.nodes` remains inspection metadata (`id`, `kind`, `label`).
It is not a serializable expression graph, a graph editor language, or a
compiler for arbitrary JSON node descriptions. The factory uses Three's TSL
expression system directly.

## Native WebGPU provider interoperability

`createWebGPUComputeProvider` and `createWebGPUPostFXProvider` accept both the
published adapter interfaces and `NativeWebGPUDevice`. A browser `GPUDevice`
can be passed directly without an application type cast. Applications retain
ownership of the device and must keep it alive until SDK provider teardown
finishes.

Render PostFX pipelines now supply a fullscreen-triangle vertex stage (UV at
location 0) by default; `vertexShaderCode` and `vertexEntryPoint` can replace it.
`blendMode` maps to native WebGPU color/alpha blend components. `replace`
disables blending, `alpha` uses source alpha with one-minus-source-alpha as the
destination factor, and `additive` uses source alpha with destination factor
one. Depth-enabled fullscreen passes do not write depth and use comparison
`always`. Shader creation, encoding and submission error scopes are paired on
failure as well as success; cleanup does not replace the primary failure.

The alpha API correction changes the exported low-level
`WebGPUPostFXRenderPipelineDescriptor` to include its required vertex stage,
`WebGPUPostFXBlendState` to include `color`/`alpha`, and
`WebGPUPostFXDepthStencilState` to describe depth write/comparison state. Code
implementing custom adapter devices must accept these corrected native
descriptors. The high-level `blendMode` input remains unchanged. These
corrections are recorded before a stable API freeze.

The real-device fixture `scripts/fixtures/gpu-postfx-consumer.js` verifies an
offscreen compute pass and three render passes, native blending/depth, pixel
readback and pipeline reuse. It does not certify automatic composition with
the SDK scene's color target. Resource bind groups and more elaborate scene
sampling can be encoded by the application's `applyEffect` callback; they are
not supplied by the simple `autoRender`/`autoDispatch` path.

`createWebXRRuntimeProvider` also accepts the browser's native `XRSystem`
through `NativeWebXRRuntime`. Pending native permission requests are invalidated
on manager disposal; sessions and hit-test sources arriving late are closed or
cancelled. Failure of an application stop, end or release hook does not skip
the remaining native/resource cleanup. In an SDK engine, its native session is
attached to Three's WebGL XR manager for a projection/WebGL layer and per-view
SDK scene rendering. Ordinary RAF resumes after native session end; screen
postprocessing is bypassed during XR. Native WebGPU XR is explicitly unsupported.
Startup has a five-second first-view-frame deadline. Its `renderFrameCount`
and `renderedViewCount` metrics describe only the first rendered frame. Software
mock views are not physical device coverage. Unresolved renderer setup
cancellation or failed native teardown terminates the engine; recreate it.
