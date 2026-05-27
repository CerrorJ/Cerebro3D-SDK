# Cerebro3D-SDK 阶段 G Provider Hardening 清单

## 1. 文档目的

阶段 F 已标记为 `alpha complete`：F1-F5 已具备首轮 provider alpha path，F6 已具备 provider smoke / browser automation / manifest contract。

阶段 G 的目标不是重新定义 provider 入口，而是在保持阶段 F facade-only、diagnostics-first、可回滚契约的前提下，把 provider 从 alpha path 推进到更接近可生产使用的 hardening path。

## 2. 阶段 G 定位

一句话定义：

> 阶段 G 是 provider hardening 阶段：围绕已完成的真实 provider alpha path，补齐更深的真实运行语义、边界测试、fixture 场景与自动化验收口径。

阶段 G 默认继承阶段 F 的约束：

- 不暴露底层 GPU / physics / XR runtime object 给业务侧。
- 不绕过 `CerebroEngine` facade 新增平铺 API。
- 不把 provider adapter 做成 escape hatch。
- 不削弱 unsupported / degraded / rollback diagnostics。
- 不让 playground demo 成为唯一 provider 实现。

## 3. 当前阶段结论

当前建议口径：

- 阶段 F：alpha complete
- 阶段 G：G1 alpha complete，G6 in progress

阶段 G 当前状态：

| 主线 | 当前状态 | 建议结论 |
| --- | --- | --- |
| G1 Physics Hardening | alpha complete | 已完成 contact pair fixture、collision/material/filter 深测、observability summary 与 joint / sensor contract proposal |
| G2 Compute Hardening | in progress | 已启动 multi-dispatch contract，并接入 playground/browser hardening smoke |
| G3 TSL Hardening | pending | 接真实 Three.js node material graph adapter path |
| G4 WebGPU PostFX Hardening | started | 已启动 multi-pass contract 与 browser hardening smoke |
| G5 XR Hardening | started | 已启动 session start/result browser hardening smoke，并补充 WebXR opt-in / click activation summary |
| G6 Automation / CI-adjacent | in progress | 已新增 F6 / G1 smoke CI-adjacent workflow manifest、selftest 与 manifest-driven summary validation |

## 4. 推荐落地顺序

建议阶段 G 按以下顺序推进：

1. `G1 Physics Hardening`
2. `G6 Automation / CI-adjacent`
3. `G2 Compute Hardening`
4. `G4 WebGPU PostFX Hardening`
5. `G3 TSL Hardening`
6. `G5 XR Hardening`

原因：

- Physics 最容易在本地稳定复现，不依赖真实 GPU / XR 设备。
- F6 automation contract 已具备，可尽早承接 G 阶段更深 fixture。
- Compute / PostFX 依赖 WebGPU 环境，但仍可在 browser smoke 中验证。
- TSL 与真实 Three.js node material graph 耦合更高，建议在 hardening contract 稳定后推进。
- XR 真实设备、权限与 secure context 不稳定，适合最后做分层验证。

## 5. G1 Physics Hardening

当前结论：`alpha complete`。

### 5.1 目标

把阶段 F 的 Rapier provider alpha path，从单体 fixture / step metrics / debug lines，推进到更接近真实业务场景的物理 hardening 闭环。

首批目标：

- 构造 contact pair fixture。
- 验证 contact report 从 expected blocked 推进到 passed。
- 深测 material / collision filter 到 Rapier collider descriptor 的映射。
- 评估 sensor / joint / trigger 的稳定 facade 需求。
- 保持 provider runtime object 不进入业务 facade。

### 5.2 推荐拆分

G1.1 contact pair fixture：

- 状态：browser smoke ready。
- 已新增两个稳定命名对象的 fixture：`apps/playground/public/fixtures/phase-g-physics-contact-pair.obj`。
- 已通过 stable assets / selection / transform facade 准备 smoke 前提。
- 已新增 `phase-g-physics-hardening` scenario，用于验证 contact report、body state、step metrics、debug lines。
- 已新增独立 hardening smoke runner / manifest：
  - `apps/playground/scripts/run-phase-g-physics-hardening-browser-smoke.mjs`
  - `apps/playground/smoke/phase-g-physics-hardening-smoke.manifest.json`
- 已新增 package script：`smoke:physics-hardening-browser:serve`。
- 当前 browser smoke 结果：`8 passed / 0 blocked / 0 failed`，`hardeningReady=true`。

G1.2 collision / material / filter 深测：

- 状态：browser smoke ready。
- 已在 `packages/core/tests/physics-manager.test.ts` 覆盖：
  - Rapier provider body state 中的 material snapshot 回流
  - Rapier provider body state 中的 filter snapshot 回流
  - 非法 material snapshot diagnostics
  - 非法 filter snapshot diagnostics
- 已在 `packages/core/src/physics/RapierPhysicsProvider.ts` 回传 material/filter snapshot，仍保持 facade-only。
- 已在 `phase-g-physics-hardening` scenario 增加 material / filter snapshot 步骤。
- 当前 browser smoke 结果：`10 passed / 0 blocked / 0 failed`，`hardeningReady=true`。

G1.3 provider state observability：

- 状态：smoke summary ready。
- 已保持 step metrics / body state / debug lines 稳定输出。
- 已在 `smoke:physics-hardening-browser:serve` summary 中增加 `observabilitySummary`：
  - `contactEvents`
  - `bodyStates`
  - `materialSnapshots`
  - `filterSnapshots`
  - `debugLines`
  - `stepMetrics`
- 当前真实 browser summary：`contactEvents=1`、`bodyStates=1`、`materialSnapshots=1`、`filterSnapshots=1`、`debugLines=30`、`stepMetrics=true`。
- 不暴露 Rapier world / body / collider 实例。

G1.4 joint / sensor 评估：

- 状态：contract proposal ready。
- 已新增 `docs/zh/cerebro3d-phase-g-physics-joint-sensor-contract-proposal.md`。
- 已明确 facade 语义、diagnostics、rollback 与 provider adapter 边界。
- 暂不直接大规模实现 joint / sensor / trigger。

## 6. G2 Compute Hardening

目标：

- 支持 multi-pass compute scenario。
- 明确 command buffer / bind group reuse 语义。
- 增强 async GPU error reporting。
- 保持 resource / runtime binding 由 manager 拥有。

当前进展：

- 状态：provider diagnostics / reuse hardening in progress。
- `ComputeTaskDefinition` 已新增可选 `dispatches`，兼容既有单 `dispatch`。
- `ComputeProviderDispatchContext` / `ComputeTaskRunContext` / task snapshot 已输出 `dispatches`。
- provider dispatch metrics 已新增 `dispatchCount`，用于区分 single-dispatch 与 multi-dispatch result signal。
- `createWebGPUComputeProvider({ autoDispatch: true })` 已可在一个 task 内顺序编码多个 compute dispatch，并输出多个 command buffer。
- `createWebGPUComputeProvider()` 已新增 opt-in 的 pipeline / bind group layout / bind group reuse 开关，并通过 metrics 输出 created / reused 计数。
- `createWebGPUComputeProvider()` 已新增 `errorScope` / `awaitErrorScope`，可把 WebGPU async GPU error scope 归一为 provider diagnostics，不暴露原始 GPU runtime。
- playground 已新增 `phase-g-compute-hardening` scenario，验证 multi-dispatch task registration / contract / result。
- 已新增 `apps/playground/scripts/run-phase-g-compute-hardening-browser-smoke.mjs` 与 `apps/playground/smoke/phase-g-compute-hardening-smoke.manifest.json`。
- G6 CI-adjacent workflow 已串联 F6 provider smoke、G2 compute hardening smoke 与 G1 physics hardening smoke。
- playground compute hardening scenario 已新增 diagnostics summary step，browser smoke summary 可读取 `created/reused pipeline`、`created/reused bind group/layout` 与 `gpuErrorCount`。
- 当前默认 browser smoke 结果为 expected blocked：`2 passed / 2 blocked / 0 failed`，`ok=true`，用于表达 WebGL 默认 runtime 下 compute hardening前提不足但契约完整。

首批验收：

- browser smoke 能区分 single-pass 与 multi-pass result signal。
- coverage gate / CI-adjacent summary 可读取 compute hardening result 与 diagnostics signal。
- core 单测已覆盖 compute provider reuse metrics 与 awaited GPU error scope failure path。

## 7. G3 TSL Hardening

目标：

- 接入真实 Three.js node material graph adapter path。
- 保持 material binding snapshot / runtime binding snapshot 为唯一 provider context。
- 不把 node material / graph runtime object 暴露到 facade。

首批验收：

- playground fixture 能验证真实 node material apply / cleanup。
- smoke 输出 `activation:<status>` 之外的 graph detail summary。

当前进展：

- 状态：graph detail snapshot started。
- `TSLGraphDefinition` 已新增可选 `nodes`，通过 `TSLGraphNodeSnapshot` 暴露稳定 graph detail。
- `TSLProviderGraphContext` 已向 provider 传入 `graphNodes`，仍不暴露真实 node material / graph runtime object。
- `TSLProviderActivationMetrics` / snapshot 已新增 `graphNodeCount`。
- `BasicTSLProvider` runtime snapshot 已保存并克隆 `graphNodes`。
- playground dogfood TSL graph 已声明 3 个 graph nodes，Phase F provider smoke 的 TSL activation result detail 会输出 graph node count。
- playground 已新增 `phase-g-tsl-hardening` scenario，自动化加载 fixture 并选择对象后验证 graph node contract / activation result / cleanup。
- 已新增 `apps/playground/scripts/run-phase-g-tsl-hardening-browser-smoke.mjs` 与 `apps/playground/smoke/phase-g-tsl-hardening-smoke.manifest.json`。
- G6 CI-adjacent workflow 已串联 F6 / G3 / G2 / G1 四条 smoke。
- 当前默认 TSL browser smoke 结果为 expected blocked：`3 passed / 2 blocked / 0 failed`，`ok=true`，并可读取 `graphNodeCount=3`。
- core 单测已覆盖 graph node snapshot、provider context 与 activation metrics。

## 8. G4 WebGPU PostFX Hardening

目标：

- 从 provider apply result 推进到 render graph / multi-pass / pipeline reuse。
- 明确 GPU error scope 与 command submission 的失败语义。
- 保持 render pass / command encoder / pipeline 不进入业务 facade。

首批验收：

- browser smoke 能验证 multi-pass postfx result。
- apply result metrics 能区分 render pipeline / compute pipeline / command buffer。

当前进展：

- 状态：multi-pass browser hardening smoke started。
- playground 已新增 `phase-g-postfx-hardening` scenario，验证 provider attachment、compute/render multi-pass contract、apply result 与 metrics summary。
- playground G4 hardening effect 绑定 1 个 compute pipeline 与 1 个 render pipeline，apply metrics 可读取 `pipelineCount`、`computePipelineCount`、`renderPipelineCount`、`createdPipelineCount`、`reusedPipelineCount`、`submittedCommandBufferCount` 与 `gpuErrorCount`。
- core WebGPU PostFX provider 已新增 opt-in `reusePipelines` 与 `created/reused pipeline` metrics，用于区分 pipeline 创建与复用。
- core 单测已覆盖同一个 PostFX effect 内 compute pass -> render pass 的顺序 command submission，metrics 可区分 1 个 compute pipeline、1 个 render pipeline 与 2 个 command buffer。
- 已新增 `apps/playground/scripts/run-phase-g-postfx-hardening-browser-smoke.mjs` 与 `apps/playground/smoke/phase-g-postfx-hardening-smoke.manifest.json`。
- PostFX hardening browser runner 已新增 WebGPU 专用启动路径：显式 `--backend webgpu` 时使用 `--enable-unsafe-webgpu`，不再带 `--disable-gpu`。
- 已新增 `smoke:postfx-hardening-browser:selftest` 与 `smoke:postfx-hardening-browser:webgpu`，用于区分默认 expected-blocked smoke 与显式 WebGPU smoke。
- 当前显式 WebGPU browser smoke 结果：`5 passed / 0 blocked / 0 failed`，`hardeningReady=true`，并可读取 `pipelineCount=2`、`computePipelineCount=1`、`renderPipelineCount=1`、`createdPipelineCount=2`、`reusedPipelineCount=0`。
- G6 CI-adjacent workflow 已串联 F6 / G3 / G4 / G2 / G1 五条 smoke。
- 当前默认 PostFX browser smoke 结果为 expected blocked：`2 passed / 3 blocked / 0 failed`，`ok=true`，并可读取 `pipelineCount=2`、`computePipelineCount=1`、`renderPipelineCount=1`。

## 9. G5 XR Hardening

目标：

- 验证真实设备 WebXR session。
- 补 session render loop / reference space / hit-test lifecycle。
- 明确 secure context、permission prompt、device availability 的自动化边界。

首批验收：

- 文档化真实设备 smoke 条件。
- browser smoke 在无设备环境保持 expected blocked。
- 手工或设备环境 smoke 能导出 start / stop / render loop summary。

当前进展：

- 状态：session start/result browser hardening smoke started。
- playground 已新增 `phase-g-xr-hardening` scenario，验证 provider attachment、session/capability contract、start result、metrics summary 与 cleanup。
- 已新增 `apps/playground/scripts/run-phase-g-xr-hardening-browser-smoke.mjs` 与 `apps/playground/smoke/phase-g-xr-hardening-smoke.manifest.json`。
- dogfood report / browser summary 已新增 XR environment summary，可读取 `secureContext`、`xrApiAvailable`、`providerBacked` 与 `runtimeKind`。
- XR browser summary 已新增 `realDevicePreflight`，用于区分“可尝试真机 smoke 的前置条件”与“已经覆盖真机权限、设备、render loop”。
- `realDevicePreflight` 已细分 `sessionStartSignal` 与 `blockingSignal`，可区分 `provider-smoke-runtime`、`user-activation`、`hit-test-feature`、`permission`、`device-availability` 等阻塞来源。
- 已新增 `smoke:xr-hardening-browser:selftest` 与 `smoke:xr-hardening-browser:real-device-preflight`；默认 CI-adjacent 不要求真机，显式 preflight gate 只校验 secure context 与 WebXR API 前置条件。
- 已新增 `--require-real-device-coverage` 与 `smoke:xr-hardening-browser:real-device-coverage`；该入口显式要求真实 WebXR runtime、click user activation、permission/device availability 与 device render-loop 覆盖，适合真机/设备 smoke，不进入默认 CI-adjacent。
- 已新增 `docs/zh/cerebro3d-phase-g-xr-real-device-smoke-guide.md`，沉淀真机 / 设备 smoke 的前置条件、命令入口、预期失败、通过标准与 artifact 建议。
- playground 已新增显式 `?xr-runtime=webxr` opt-in wiring，G5 runner 已新增 `--xr-runtime webxr` 与 `smoke:xr-hardening-browser:webxr`；默认仍为 `provider-smoke`，不影响 CI-adjacent 稳定路径。
- G5 runner 已新增显式 `--user-activation evaluate|click`，compact summary 输出 `requestedUserActivation`，用于区分默认 CDP evaluate 路径与真实用户手势 click 路径。
- 已新增 `smoke:xr-hardening-browser:webxr-click`，通过 CDP 注入按钮并 dispatch 鼠标点击，在用户手势中触发现有 `runXRHardening()` automation bridge。
- G6 CI-adjacent workflow 已串联 F6 / G3 / G5 / G4 / G2 / G1 六条 smoke。
- 当前默认 XR browser smoke 结果：`5 passed / 0 blocked / 0 failed`，`hardeningReady=true`，并可读取 `capabilityBindingCount=2`、`runtimeBindingCount=2`、`resolvedRuntimeBindingCount=2`。
- 当前显式 WebXR opt-in smoke 结果为 expected blocked：`2 passed / 3 blocked / 0 failed`，`requestedXRRuntime=webxr`，`requestedUserActivation=evaluate`，`sessionStartSignal=user-activation-blocked`，`blockingSignal=user-activation`。
- 当前显式 WebXR click activation smoke 结果为 expected blocked：`2 passed / 3 blocked / 0 failed`，`requestedXRRuntime=webxr`，`requestedUserActivation=click`；已越过 user activation，当前阻塞点为无设备/headless 环境下 `hit-test` feature 不可用，`sessionStartSignal=session-created-before-feature-block`，`blockingSignal=hit-test-feature`。
- 当前显式 real-device coverage gate 在本地 headless 环境预期失败，失败原因会保留 `real-device-coverage-incomplete`、`headset-device-availability`、`device-render-loop` 与具体 `blocking-signal:*`，避免把“未覆盖真机”误判成自动化通过。
- 当前默认 smoke 明确属于 `providerBacked=true` / `runtimeKind=provider-smoke` 覆盖；`realDevicePreflight.coverageStatus=not-covered` 仍明确表示真实 headset permission、device availability 与设备 render loop 尚未覆盖。

## 10. G6 Automation / CI-adjacent

目标：

- 复用 F6 manifest contract。
- 增加 G 阶段 hardening smoke manifest。
- 将 summary/full output artifact 约定沉淀为 CI-adjacent workflow。

首批验收：

- 状态：aggregate workflow ready。
- 已生成 G 阶段 smoke manifest。
- hardening smoke 支持 `outputSchemaVersion`、`ok`、`suggestedExitCode`、`reasons`。
- 已新增 `apps/playground/smoke/phase-g-ci-adjacent-workflow.manifest.json`，串联 F6 provider browser smoke 与 G1/G2/G3/G4/G5 hardening browser smoke。
- 已新增 `pnpm --filter playground run smoke:ci-adjacent:selftest`。
- 已新增 `pnpm --filter playground run smoke:ci-adjacent`，可顺序执行 F6 / G1 smoke 并产出统一 summary。
- aggregate runner 已读取子 smoke manifest 的 summary field contract，并把缺失字段标记为 `summary-field-missing`，避免缺字段 summary 被误判为通过。
- aggregate runner 的 summary field contract 已支持 `observabilitySummary.runtimeKind` 这类嵌套字段路径，G5 XR environment summary 已纳入聚合字段校验。
- 当前 aggregate workflow 结果：`6 passed / 0 failed / 6 total`，`ok=true`。
- 默认本地环境可跑出稳定 expected blocked / passed 结果。

## 11. 阶段 G 验收口径

阶段 G 不要求一次完成所有真实 provider 深挖。

阶段 G alpha 验收建议为：

- G1 Physics hardening 至少完成 contact pair fixture 与 smoke。
- G6 至少能承接一个 hardening smoke workflow。
- 所有新增能力保持 facade-only。
- 所有新增失败路径进入 structured diagnostics。
- `pnpm --filter @cerebro3d/core test` 通过。
- `pnpm --filter playground run build` 通过。
- 对应 browser smoke / selftest 通过。
