# Cerebro3D Playground

`apps/playground` 是 `@cerebro3d/core` 的接入验证与 dogfood 应用。

当前用途：

- 验证稳定 facade 是否能覆盖核心业务操作。
- 承接阶段 B / C / D 的交互、材质、纹理、阴影、后处理、时间与动画能力演示。
- 承接阶段 E 的消费层验证，直接通过 facade 驱动 `TSL`、`Compute`、`WebGPU PostFX`、`XR`、`Physics`。
- 承接阶段 E 的预设验证流，快速复现“支持路径 / 退化路径 / 选中对象生命周期路径”。
- 承接阶段 F 的 provider smoke，验证 provider alpha path 是否能形成可导出的自动化信号。

## 当前 Phase E Dogfood 范围

playground 现在内置了一组最小的阶段 E 样例注册：

- `TSL`
  绑定当前选中对象，验证 `graph/object runtime coordination` 的消费入口。
- `Compute`
  注册受控 `resource/task/runtimeBindings`，验证 `buffer-range` 与 `texture-region` 语义。
- `WebGPU PostFX`
  注册 `pipeline/effect/postProcessingBindings`，验证与通用后处理层的受控协同。
- `XR`
  注册 `capability/session/runtimeBindings`，验证 API 不可用或 backend 不匹配时的结构化退化。
- `Physics`
  注册 `backend/world/body`，验证 `world/body runtime coordination` 与 step 链路。

同时 playground 现在还提供四类预设验证流：

- `Run Recommended Suite`
  按推荐顺序串联 `Unsupported Sweep -> Selection Lifecycle Sweep -> Repeatability Sweep`，适合作为阶段 E 的默认回归入口。

- `Run Unsupported Sweep`
  在当前 backend / API 条件下顺序触发 `Compute / WebGPU PostFX / XR`，快速观察 unsupported、feature-disabled 或成功路径。
- `Run Selection Lifecycle Sweep`
  基于当前选中对象顺序触发 `TSL activate -> Physics start -> step -> stop -> TSL deactivate`，快速验证对象参与的 runtime lifecycle。
- `Run Repeatability Sweep`
  在一次 cleanup 之后再次进入 `TSL / Physics` 路径，验证同一条 runtime path 是否具备稳定重入能力。

这些样例继续遵守以下边界：

- 只通过稳定 facade 消费能力。
- 不向业务侧泄露底层 `three`、WebGPU、WebXR 或物理 runtime 对象。
- 保持 `feature gate`、structured diagnostics 与 degraded / unsupported 语义可观察。

## 启动

```bash
pnpm dev
```

## 构建

```bash
pnpm --filter playground run build
```

## Phase F Provider Smoke

playground 当前也提供阶段 F provider smoke 入口：

- `Run Provider Smoke`
- `Provider Alpha Smoke Markdown`
- `Provider Alpha Smoke JSON`
- `smoke/phase-f-provider-smoke.manifest.json`

导出的 JSON 可以用 CLI 判定：

```bash
pnpm --filter playground run smoke:provider-report -- path/to/provider-smoke-report.json
```

也可以先跑内置 fixture 和 selftest：

```bash
pnpm --filter playground run smoke:provider-report:fixture
pnpm --filter playground run smoke:provider-report:selftest
pnpm --filter playground run smoke:provider-browser:selftest
```

如果本机已经启动 playground dev server，也可以直接用浏览器执行层跑真实页面：

```bash
pnpm --filter playground run dev
pnpm --filter playground run smoke:provider-browser -- --url http://127.0.0.1:5173
```

或者直接运行一键版，由脚本临时启动 playground dev server 并在结束后清理：

```bash
pnpm --filter playground run smoke:provider-browser:serve -- --output smoke/latest-provider-browser-smoke.report.json
```

`smoke:provider-browser` 会通过 Chrome DevTools Protocol 启动或连接 Chrome/Edge，等待 playground automation bridge ready，运行 provider smoke，然后复用同一套 evaluator 输出 report/evaluation JSON。
输出里会附带 `ok` 与 `suggestedExitCode`，便于脚本直接判断是否通过。
如果结果未通过，还会附带 `reasons`，用于快速判断是 scenario、automationReady 还是 coverage gate 的问题。
如果只希望在终端打印精简 evaluation，可以传 `--summary-only`；此时 `--output` 仍会写出完整 JSON artifact。
如果希望同时保存轻量 summary，可以传 `--summary-output <path>`。

```bash
pnpm --filter playground run smoke:provider-browser:serve -- --summary-only --summary-output smoke/latest-provider-browser-smoke.summary.json --output smoke/latest-provider-browser-smoke.report.json
```

如果要逐步收紧 provider result observability，可以显式设置最小 result signal 覆盖数：

```bash
pnpm --filter playground run smoke:provider-report -- smoke/phase-f-provider-smoke-ready.report.json --min-provider-result-coverage 1
pnpm --filter playground run smoke:provider-browser:serve -- --min-provider-result-coverage all
```

该门槛默认关闭；只有显式传参时才会因为 coverage 不足返回非 0。
`n` 的有效范围为 `0..5`，也可以传 `all` 表示要求全部 provider result signal 覆盖。

如果当前页面已经加载了带稳定名称的模型对象，可以让 browser runner 在 smoke 前通过稳定 selection facade 准备选中态：

```bash
pnpm --filter playground run smoke:provider-browser -- --url http://127.0.0.1:5173 --prepare-selection Robot
```

`--prepare-selection` 会调用 `engine.selection.selectByName()`；找不到对象时不会访问内部 runtime，也不会把底层 Three.js 对象暴露给自动化层。

也可以先通过公开 assets facade 加载外部 fixture model，再按名称准备 selection：

```bash
pnpm --filter playground run smoke:provider-browser:serve -- --load-model-url /fixtures/robot.glb --load-model-extension glb --prepare-selection Robot
```

`--load-model-url` 只调用 `engine.assets.loadModelFromURL()`，不会在 automation bridge 中创建私有 scene object。

仓库内也提供一个轻量 OBJ fixture，可直接用于默认 browser smoke：

```bash
pnpm --filter playground run smoke:provider-browser:serve -- --use-provider-smoke-fixture --min-provider-result-coverage 2
```

如果当前浏览器支持 WebGPU，可以显式请求 WebGPU backend，将 Compute / TSL / WebGPU PostFX result signal 一起纳入覆盖：

```bash
pnpm --filter playground run smoke:provider-browser:serve -- --backend webgpu --use-provider-smoke-fixture --min-provider-result-coverage 3
```

等价的专用入口：

```bash
pnpm --filter playground run smoke:provider-browser:webgpu-fixture
```

该入口默认使用精简输出，适合放进本地自动化或 CI-adjacent 日志。

在支持 WebGPU 的浏览器环境中，该路径当前可达到 `5/5 provider result signals covered`。

退出码约定：

- `0`：provider smoke report 可作为自动化通过信号
- `1`：provider smoke 已运行但存在 unexpected failed / blocked 或 provider key 缺失
- `2`：provider smoke 未运行或输入无效

## 使用建议

- 先加载模型，再点击对象，方便测试 `TSL` 与 `Physics` 的选中对象绑定语义。
- 如果只是想先跑一轮标准回归，优先点击 `Run Recommended Suite`。
- 在 `WebGL` backend 下，部分阶段 E 能力会按设计返回 `unsupported` / `degraded`，这是当前 dogfood 要验证的内容之一。
- 优先用预设验证流做一轮复现，再根据 `Recent Issues / Recent Events` 面板查看结构化诊断轨迹。
- 如果只是想走一条最短 dogfood 路径，可以直接用 `Run Suite + Copy Markdown` 或 `Run Suite + Download Markdown`，一次完成回归与报告带出。
- 运行完 scenario 或 suite 后，可以直接复制或下载 `Dogfood Report`，把 runtime context、scenario history 与 diagnostics 摘要一起带出 playground。
- report 区域当前也已经改成注册式 action 列表，后续如果继续补 example / demo 快捷流，优先在 action registry 上扩展，而不是继续往页面里硬编码按钮。
- scenario 与 report action 之外，playground 当前也补了 `Workflow Manifest`，把推荐回归流、支持探测流、生命周期验证流与重入验证流沉淀成标准入口。
- 如果要验证阶段 F provider alpha path，优先运行 `Run Provider Smoke`，再用 `Provider Alpha Smoke JSON` 交给 CLI evaluator。
- 如果想确认 cleanup 后是否还能稳定重入同一条能力路径，再补跑一轮 `Run Repeatability Sweep`。
- 如果后续继续推进阶段 E，优先在这个 playground 里先消费一轮，再决定是否继续深化 manager 侧 runtime semantics。

## 相关文档

- `docs/zh/cerebro3d-phase-e-playground-dogfood-guide.md`
- `docs/zh/cerebro3d-phase-f-provider-smoke-guide.md`
