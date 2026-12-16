# Cerebro3D SDK Phase F Provider Smoke Guide

本文档聚焦阶段 `F6 Examples / Automation` 的第一条 provider smoke 路径。

阶段 F 已经让多条高级能力从 manager contract 推进到 provider adapter alpha path：

- `PhysicsProvider`
- `ComputeProvider`
- `TSLProvider`
- `WebGPUPostFXProvider`
- `XRRuntimeProvider`

F6 的目标不是把这些 provider 伪装成生产完整能力，而是把它们沉淀成可复跑、可解释、可导出的 smoke workflow。

## 1. 当前入口

当前 provider smoke 入口位于 `apps/playground` 的 Phase E/F dogfood 面板中。

启动 playground：

```bash
pnpm --filter playground run dev
```

构建验证：

```bash
pnpm --filter playground run build
```

当前新增的入口包括：

- Scenario：`provider-smoke-suite`
- Workflow：`provider-alpha-smoke`
- Actions：
  - `run-provider-smoke-copy-markdown`
  - `run-provider-smoke-download-json`
- Artifacts：
  - `provider-alpha-smoke-markdown`
  - `provider-alpha-smoke-json`
- Automation evaluator：`apps/playground/src/phase-f-provider-smoke.ts`
- CLI evaluator：`apps/playground/scripts/evaluate-phase-f-provider-smoke.mjs`
- Machine-readable manifest：`apps/playground/smoke/phase-f-provider-smoke.manifest.json`
- Fixture reports：
  - `apps/playground/smoke/phase-f-provider-smoke-ready.report.json`
  - `apps/playground/smoke/phase-f-provider-smoke-unexpected-failed.report.json`
- Selftest：`apps/playground/scripts/selftest-phase-f-provider-smoke.mjs`
- Browser runner selftest：`apps/playground/scripts/selftest-phase-f-provider-browser-smoke.mjs`

这些入口复用现有 dogfood registry，不在页面里新增独立的硬编码流程。

## 2. Smoke 覆盖范围

`provider-smoke-suite` 当前覆盖以下信号：

| 能力线 | Provider 信号 | Lifecycle 信号 |
| --- | --- | --- |
| Compute | task `providerAttached`, `lastDispatchResult` | provider dispatch |
| TSL | graph `providerAttached`, `lastActivationResult` | provider activation / cleanup |
| WebGPU PostFX | effect `providerAttached`, `lastApplyResult` | provider enable / cleanup |
| XR | session `providerAttached`, `lastStartResult` | provider start / cleanup |
| Physics | backend `providerAttached` | provider world start / step / cleanup |

其中 TSL 和 Physics 依赖当前 selection。

如果没有 selection，相关步骤应为 `blocked`，不是失败。

## 3. 结果语义

### passed

`passed` 表示当前 runtime 满足该 provider smoke 步骤的前提，并且 lifecycle 完成。

典型例子：

- sample task/effect/session/backend 暴露 `providerAttached=true`
- XR inline session 可以通过 Basic runtime provider start/stop
- Physics 在 selection 存在时可以 start/step/stop

### blocked

`blocked` 表示当前环境不满足 precondition，但退出路径符合设计。

典型原因：

- 当前 backend 是 `webgl`，Compute / WebGPU PostFX 需要 `webgpu`
- 没有 selection，TSL / Physics 无法绑定对象
- 浏览器没有 WebXR API、权限、secure context 或真实设备支持

这类结果可以进入 report，作为当前 runtime 限制的可解释记录。

### failed

`failed` 表示偏离 provider smoke contract。

需要关注：

- provider attachment 缺失
- cleanup 抛出未分类异常
- 本应 blocked 的 precondition 变成未包装错误
- manager state 或 diagnostics 没有留下可解释信号

## 4. Report 字段

dogfood report 的 `runtimeContext` 现在包含两组 provider 相关信息：

```json
{
  "runtimes": {
    "compute": "unsupported:webgl / ... / provider:adapter / ...",
    "xr": "native / ... / provider:adapter / ..."
  },
  "providers": {
    "tsl": "none",
    "compute": "adapter / idle / dispatch:completed",
    "webgpuPostfx": "adapter / idle",
    "xr": "adapter / idle / start:started",
    "physics": "adapter / idle"
  }
}
```

建议 automation 优先读取：

- `scenarioReport.currentScenario.scenarioId`
- `scenarioReport.currentScenario.counts`
- `scenarioReport.currentScenario.steps[].outcome`
- `runtimeContext.providers`
- `runtimeContext.diagnostics.recentIssueCount`

playground 也提供纯函数判定入口：

```ts
import { evaluatePhaseFProviderSmokeReport } from './phase-f-provider-smoke'

const evaluation = evaluatePhaseFProviderSmokeReport(report)
```

`evaluation.automationReady` 为 `true` 时，表示：

- 当前 report 的 scenario 是 `provider-smoke-suite`
- 没有 unexpected failed step
- blocked step 都属于当前允许的 runtime / selection precondition block
- `runtimeContext.providers` 包含 TSL / Compute / WebGPU PostFX / XR / Physics 五个 provider key

CLI evaluator 与 browser runner 输出都会附带：

- `outputSchemaVersion`：当前 browser runner 输出 schema 版本，来自 manifest
- `ok`：综合 `automationReady` 与 coverage gate 的最终判定
- `suggestedExitCode`：当前结果对应的建议退出码，便于脚本直接复用
- `reasons`：未通过时的稳定原因数组，当前可能包含 `scenario-not-matched`、`automation-not-ready`、`provider-result-coverage-gate`

机器可读 manifest 当前包含：

- `scenarioId`
- `workflowId`
- `artifactIds`
- `providerKeys`
- `outputSchemaVersion`
- `allowedBlockedStepLabels`
- `exitCodes`
- `runOutcomeReasons`
- `coverageGate`
- `outputFields`
- `browserSummaryFields`

CLI 输出的 evaluation 也会带上 manifest 摘要，方便脚本侧确认 report contract 版本。
evaluation 还会输出 `providerResultSignals` 与 `missingProviderResultSignals`：

- `providerResultSignals` 从 `runtimeContext.providers` 中提取 `dispatch:` / `activation:` / `apply:` / `start:` / `step metrics` 等稳定 provider result 信号。
- `missingProviderResultSignals` 只用于观测当前 provider result 覆盖面，不会单独让 `automationReady=false`；真正的回归判定仍以 failed / unexpected blocked / missing provider key 为准。
- `providerResultCoverage` 汇总当前 result signal 覆盖数量，例如 `1/5 provider result signals covered`；浏览器执行层也会把该字段提升到输出顶层，方便 CI / 本地脚本直接读取。
- `resolveProviderSmokeRunOutcome(evaluation, coverageGate)` 是 CLI evaluator 与 browser runner 共享的最终判定入口，统一生成 `ok`、`suggestedExitCode` 与 `reasons`。
- `parseCoverageMinimum(value)` 也是共享契约，CLI evaluator 与 browser runner 使用同一套 `0..5 / all` 解析规则。

离线脚本入口：

```bash
pnpm --filter playground run smoke:provider-report -- path/to/provider-smoke-report.json
```

如果希望把 provider result coverage 作为可选门槛，可以显式传入最小覆盖数量：

```bash
pnpm --filter playground run smoke:provider-report -- path/to/provider-smoke-report.json --min-provider-result-coverage 1
pnpm --filter playground run smoke:provider-report -- path/to/provider-smoke-report.json --min-provider-result-coverage all
```

该门槛默认关闭；只有显式传参时，coverage 不足才会让 CLI 返回非 0。

也可以从 stdin 读取 report JSON：

```bash
cat path/to/provider-smoke-report.json | pnpm --filter playground run smoke:provider-report
```

内置 fixture / selftest：

```bash
pnpm --filter playground run smoke:provider-report:fixture
pnpm --filter playground run smoke:provider-report:selftest
```

退出码约定：

- `0`：report 匹配 provider smoke，且 `automationReady=true`
- `1`：report 匹配 provider smoke，但存在 unexpected failed / blocked 或 provider key 缺失
- `2`：report 未运行 provider smoke，或输入 JSON 无法解析

## 5. 推荐手工流程

无模型 / 无 selection 时：

1. 打开 playground。
2. 运行 `Run Provider Smoke`。
3. 确认结果可以是 `passed + blocked`，但不应有 `failed`。
4. 导出 `Provider Alpha Smoke JSON`，保存当前 runtime 限制。

有模型 / 有 selection 时：

1. 加载模型。
2. 选择一个 scene object。
3. 运行 `Run Provider Smoke`。
4. 重点观察 TSL provider activation 与 Physics provider start/step/cleanup 是否从 `blocked` 变为 `passed`。
5. 导出 `Provider Alpha Smoke Markdown` 作为 handoff/example artifact。

## 6. 自动化建议

当前 F6 已经有两层自动化入口：

- 离线 report evaluator：读取已导出的 dogfood report JSON。
- 浏览器执行层：打开 playground，运行 provider smoke，再把 report 交给同一套 evaluator。

离线 evaluator：

```bash
pnpm --filter playground run smoke:provider-report -- path/to/provider-smoke-report.json
pnpm --filter playground run smoke:provider-report:fixture
pnpm --filter playground run smoke:provider-report:selftest
pnpm --filter playground run smoke:provider-browser:selftest
```

浏览器执行层要求 playground dev server 已经启动：

```bash
pnpm --filter playground run dev
pnpm --filter playground run smoke:provider-browser -- --url http://127.0.0.1:5173
```

也可以使用一键入口，由 runner 临时启动 playground dev server：

```bash
pnpm --filter playground run smoke:provider-browser:serve -- --output smoke/latest-provider-browser-smoke.report.json
```

浏览器执行层同样支持可选 coverage 门槛：

```bash
pnpm --filter playground run smoke:provider-browser:serve -- --min-provider-result-coverage 1
```

如果只需要 CI / 本地脚本日志里的精简判定结果，可以开启 summary 输出：

```bash
pnpm --filter playground run smoke:provider-browser:serve -- --summary-only
```

`--summary-only` 只影响 stdout；如果同时传入 `--output`，文件里仍会保存完整 report / evaluation JSON。
如果希望同时保存轻量 summary，可以使用 `--summary-output <path>`：

```bash
pnpm --filter playground run smoke:provider-browser:serve -- --summary-only --summary-output smoke/latest-provider-browser-smoke.summary.json --output smoke/latest-provider-browser-smoke.report.json
```

当页面已经加载带稳定名称的模型对象时，也可以在 smoke 前准备 selection：

```bash
pnpm --filter playground run smoke:provider-browser -- --url http://127.0.0.1:5173 --prepare-selection Robot
```

`--prepare-selection` 只会通过 `engine.selection.selectByName()` 走稳定 facade；找不到对象时保持当前 selection 状态，不访问内部 runtime 对象。

如果自动化环境提供 fixture model，也可以先通过公开 assets facade 加载模型：

```bash
pnpm --filter playground run smoke:provider-browser:serve -- --load-model-url /fixtures/robot.glb --load-model-extension glb --prepare-selection Robot
```

`--load-model-url` 只调用 `engine.assets.loadModelFromURL()`；fixture 文件由外部环境提供，playground 不在 bridge 内部创建私有 scene object。

仓库内也提供一个轻量 OBJ fixture，可直接用于默认 browser smoke：

```bash
pnpm --filter playground run smoke:provider-browser:serve -- --use-provider-smoke-fixture --min-provider-result-coverage 2
```

该命令会加载 `public/fixtures/phase-f-provider-smoke.obj`，并选择 `PhaseFProviderSmokeFixture`。在默认 WebGL backend 下，TSL / Compute / WebGPU PostFX 仍可能 expected blocked，但 Physics provider 可以进入 start / step / metrics / debug-lines 路径。

如果当前浏览器支持 WebGPU，可以显式请求 WebGPU backend，把 Compute / TSL / WebGPU PostFX result signal 一起纳入覆盖：

```bash
pnpm --filter playground run smoke:provider-browser:serve -- --backend webgpu --use-provider-smoke-fixture --min-provider-result-coverage 3
```

也可以直接使用专用入口：

```bash
pnpm --filter playground run smoke:provider-browser:webgpu-fixture
```

该入口默认使用 `--summary-only`，适合放进本地自动化或 CI-adjacent 日志。在支持 WebGPU 的环境中，该路径可以达到 `5/5 provider result signals covered`。

也可以连接已经开启 remote debugging 的 Chrome/Edge：

```bash
pnpm --filter playground run smoke:provider-browser -- --debugging-url http://127.0.0.1:9222
```

浏览器执行层按以下顺序运行：

1. 保持 `provider-smoke-suite` 作为 canonical scenario id。
2. 通过 playground automation bridge 等待 engine ready。
3. 执行 `provider-smoke-suite`。
4. 读取 dogfood report JSON 与 provider smoke evaluation。
5. 调用 `evaluatePhaseFProviderSmokeReport(report)`。
6. 输出顶层 `providerResultCoverage`，用于快速观察 provider result signal 覆盖面。
7. 如果传入 `--min-provider-result-coverage`，再执行可选 coverage gate。
8. 如果传入 `--backend`，通过 playground URL 参数显式请求 `auto` / `webgl` / `webgpu` backend。
9. 如果传入 `--load-model-url`，通过 stable assets facade 加载外部 fixture model。
10. 如果传入 `--use-provider-smoke-fixture`，加载仓库内轻量 OBJ fixture 并选择 `PhaseFProviderSmokeFixture`。
11. 如果传入 `--prepare-selection`，在运行 smoke 前通过 stable selection facade 准备对象绑定前提。
12. 如果传入 `--summary-only`，stdout 只打印精简 evaluation；完整 JSON 仍可通过 `--output` 保存。
13. 如果传入 `--summary-output`，额外保存轻量 summary artifact。
14. 或将 JSON 交给 `pnpm --filter playground run smoke:provider-report`。
15. 允许 known blocked：
   - `Compute provider dispatch` on WebGL
   - `Compute provider dispatch result` when an older adapter dispatches successfully without returning observability metadata
   - `WebGPU PostFX provider enable` on WebGL
   - `TSL provider selection precondition` without selection
   - `TSL provider activation result` when an older adapter activates successfully without returning observability metadata
   - `WebGPU PostFX provider apply result` when an older adapter enables successfully without returning observability metadata
   - `XR provider start result` when an older adapter starts successfully without returning observability metadata
   - `Physics provider body preparation` without selection
   - `Physics provider contacts` when the smoke scene has no contact pair
   - `Physics provider body state` when physics body preparation is skipped
   - `Physics provider step metrics` when provider profiling metrics are unavailable
   - `Physics provider debug lines` when the smoke scene cannot create a provider debug renderable body
16. 对所有 unexpected `failed` 直接标记回归。

playground 暴露的 browser bridge 只返回 report/evaluation/status 这类业务层数据，不暴露底层 GPU/WebXR/physics runtime 实例。

## 7. 当前边界

当前 provider smoke 不覆盖：

- WebXR 真实设备权限弹窗流程
- WebXR session render loop
- WebGPU PostFX render graph node reuse
- Compute 多 pass / command reuse
- TSL 真实 Three.js node material graph

这些能力仍属于后续真实 provider 深挖，不应阻塞当前 F6 smoke 的验收。

## 8. 当前验收口径

F6 当前可视为 alpha 收口，验收口径为：

- playground 有 provider smoke scenario
- workflow manifest 有 provider alpha smoke 入口
- artifact catalog 有 provider markdown / JSON 产物
- report 可读 provider mode
- 离线 evaluator 可判定 exported report
- browser runner 可启动或连接真实 Chrome/Edge 页面执行 provider smoke
- browser runner 可通过 `--backend` 显式请求 `auto / webgl / webgpu`
- browser runner 可通过 stable assets / selection facade 加载 fixture 并准备 selection
- browser runner 可通过 `--summary-only` 输出适合脚本日志的精简 evaluation
- browser runner 可通过 `--summary-output` 单独保存轻量 summary artifact
- 可选 `--min-provider-result-coverage <n|all>` gate 可在 CLI 与 browser runner 两侧保持一致
- 默认 WebGL / 无模型路径允许 expected blocked，不伪造 provider result signal
- 在支持 WebGPU 的浏览器环境中，内置 OBJ fixture 路径可达到 `5/5 provider result signals covered`
- build / evaluator selftest / browser smoke 通过
- 当前 runtime 下 provider smoke 能输出 `passed / blocked / failed` 的结构化结果
