# Offline model fixtures

The triangle geometry in OBJ, STL, PLY, legacy VTK, FBX 7.4 ASCII, Collada 1.4.1,
glTF 2.0, GLB and ZIP32 3MF is authored for this repository. These are real file
bytes parsed by the actual Three.js loaders, rather than mocked loader results.

Regenerate the base formats with:

```powershell
python packages/core/tests/fixtures/generate-model-fixtures.py
node packages/core/tests/fixtures/generate-draco-fixture.mjs
```

Draco encoding uses the encoder already shipped by the installed Three.js. Tests
use the committed compressed asset and do not invoke an encoder or the network.

The Meshopt triangle was encoded using the MIT-licensed
[meshoptimizer v0.25 encoder](https://github.com/zeux/meshoptimizer/blob/v0.25/js/meshopt_encoder.js).
To regenerate, download that encoder locally and pass its path to
`generate-meshopt-fixture.mjs`. The encoder itself is not vendored or required at
test time. The decoded geometry remains our three-vertex triangle.

`models/sample-etc1s.ktx2` is the 966-byte
[Three.js r183 ETC1S test texture](https://github.com/mrdoob/three.js/blob/r183/examples/textures/ktx2/2d_etc1s.ktx2),
distributed under the accompanying `models/THREE-LICENSE.txt` (MIT). Its SHA256 is
`e56ddcc757fc73ff06bb0dac2a3533ce79c1e196ad895a3ff7dcc4d9de6b9d5d`.
The generator embeds that texture into our self-contained KTX2 glTF fixture.

The browser matrix uses local Three.js Draco and Basis WASM resources and the
local Meshopt module. After dependencies are installed, every test is offline.

```powershell
node packages/core/tests/run-model-loader-browser.mjs
```

The runner uses ports 5186 and 9242 by default, cleans up its Vite/browser
processes, fails on any asset failure, and writes
`artifacts/release/model-loader-browser.json`. Override `--port`, `--debug-port`, `--browser`, and
`--output` when running independent verification jobs concurrently.

The separate `run-complex-assets-browser.mjs` runner bootstraps official Khronos
CesiumMan, BoxAnimated and CC0 Avocado samples using the fixed-commit/SHA256
`complex-assets/manifest.json`. Third-party model binaries and their original
READMEs/licenses remain in the ignored `artifacts/release/complex-assets-cache/`;
they are not committed with this fixture directory or shipped in the SDK package.
It writes `artifacts/release/complex-assets.json` and independent screenshots.
See `docs/zh/complex-asset-validation.md` for the actual model sizes, observed
animation/texture/cleanup evidence and failure/recovery cases.
