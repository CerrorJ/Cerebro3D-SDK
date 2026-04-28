# Cerebro3D Playground

`apps/playground` 是 `@cerebro3d/core` 的接入验证与 dogfood 应用。

当前用途：

- 验证稳定 facade 是否能覆盖核心业务操作。
- 承接阶段 B / C / D 的交互、材质、纹理、阴影、后处理、时间与动画能力演示。
- 承接阶段 E 的消费层验证，直接通过 facade 驱动 `TSL`、`Compute`、`WebGPU PostFX`、`XR`、`Physics`。
- 承接阶段 E 的预设验证流，快速复现“支持路径 / 退化路径 / 选中对象生命周期路径”。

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

同时 playground 现在还提供两类预设验证流：

- `Run Unsupported Sweep`
  在当前 backend / API 条件下顺序触发 `Compute / WebGPU PostFX / XR`，快速观察 unsupported、feature-disabled 或成功路径。
- `Run Selection Lifecycle Sweep`
  基于当前选中对象顺序触发 `TSL activate -> Physics start -> step -> stop -> TSL deactivate`，快速验证对象参与的 runtime lifecycle。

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

## 使用建议

- 先加载模型，再点击对象，方便测试 `TSL` 与 `Physics` 的选中对象绑定语义。
- 在 `WebGL` backend 下，部分阶段 E 能力会按设计返回 `unsupported` / `degraded`，这是当前 dogfood 要验证的内容之一。
- 优先用预设验证流做一轮复现，再根据 `Recent Issues / Recent Events` 面板查看结构化诊断轨迹。
- 如果想确认 cleanup 后是否还能稳定重入同一条能力路径，再补跑一轮 `Run Repeatability Sweep`。
- 如果后续继续推进阶段 E，优先在这个 playground 里先消费一轮，再决定是否继续深化 manager 侧 runtime semantics。

## 相关文档

- `docs/zh/cerebro3d-phase-e-playground-dogfood-guide.md`
