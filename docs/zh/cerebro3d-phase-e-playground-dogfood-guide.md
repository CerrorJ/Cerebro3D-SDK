# Cerebro3D Phase E Playground Dogfood Guide

本文档聚焦 `apps/playground` 中阶段 `E` 的 dogfood 面板，目标不是演示“高级能力一定可用”，而是帮助我们稳定消费以下 facade：

- `TSL`
- `Compute`
- `WebGPU PostFX`
- `XR`
- `Physics`

同时验证它们在以下三类路径上的表现是否符合系统设计：

- 支持路径：当前 backend、API 与 feature gate 都满足能力前提，调用可以正常完成。
- 阻塞路径：前提不满足时，能力以结构化 `blocked / unsupported / degraded` 方式可观察退出。
- 异常路径：出现超出设计预期的失败，需要继续收敛 runtime contract、diagnostics 或 tests。

## 1. 设计边界

阶段 `E` 的 playground dogfood 继续遵守既有约束：

- `facade-only`
- `feature gate`
- `structured diagnostics / errors`
- 不向业务侧暴露 `three`、WebGPU、WebXR 或 physics runtime 底层实例

因此，playground 中看到的 blocked / degraded 并不天然代表 bug；只有当路径偏离“支持成功或结构化退化”这条主约束时，才应判为真正异常。

## 2. 面板构成

当前 Phase E dogfood 主要由四块组成：

- `Runtime cards`
  - 展示五条能力线的 sample 注册、激活、运行与 runtime binding 概况。
- `Recent Issues`
  - 聚合阶段 `E` 五条能力线的 degradation / error 诊断记录。
- `Recent Events`
  - 聚合阶段 `E` 五条能力线的 recent runtime events。
- `Scenarios`
  - 用预设流快速复现“支持 / 阻塞 / 生命周期”三类路径。

## 3. 如何解读状态

### 3.1 blocked

`blocked` 表示能力没有继续执行，但退出方式仍在设计内。

典型原因：

- 当前 backend 不支持该能力
- WebXR API 不存在
- feature gate 显式关闭了该能力
- 当前 selection / world lifecycle / runtime binding 前提不满足

这类结果通常应该在 `Scenario Steps` 里被视为“可解释结果”，而不是直接视为失败。

### 3.2 degraded

`degraded` 表示能力没有完全按 native 路径工作，但 manager 仍给出了受控 fallback。

观察重点：

- `Recent Issues` 中的 degradation reason
- `Recent Events` 中对应模块的 runtime event
- 是否仍然满足 facade contract 与 structured diagnostics contract

### 3.3 failed

`failed` 表示当前结果超出了既定 contract。

需要重点排查：

- 是否出现了非结构化异常
- 是否本应返回 blocked / degraded 却直接失败
- 是否 cleanup / rollback / decoordinate 链路不对称

## 4. 三条预设 Scenario

### 4.1 Run Unsupported Sweep

目标：

- 快速复现 `Compute / WebGPU PostFX / XR` 在当前 runtime 下的支持或阻塞路径

预期：

- 在 `WebGL` 或 API 不满足时，出现 `blocked` 是合理结果
- 在能力开启且环境满足时，步骤可直接 `passed`
- 不应出现无法归因的异常失败

适合回答的问题：

- 当前 runtime 到底是不支持，还是实现有 bug？
- feature gate 关闭后，能力是否仍能走结构化阻塞路径？

### 4.2 Run Selection Lifecycle Sweep

目标：

- 基于当前 selection 复现 `TSL -> Physics world start -> step -> stop -> TSL deactivate`

预期：

- 没有 selection 时应明确 `blocked`
- selection 存在且能力前提满足时，应能看到完整 lifecycle
- 若能力前提不满足，也应回到可解释的 blocked，而不是未分类失败

适合回答的问题：

- `TSL / Physics` 的 object runtime coordination 是否已能被消费层真实使用
- runtime lifecycle 是否保持对称的 activate / start / step / stop / deactivate 语义

### 4.3 Run Repeatability Sweep

目标：

- 验证 `TSL` 与 `Physics` 的 sample coordination 在一次 cleanup 之后，是否还能再次进入同一条 runtime path

预期：

- 没有 selection 时应明确 `blocked`
- 在支持路径上，应能看到“第一次进入 -> cleanup -> 第二次进入 -> 最终 cleanup”
- 如果第二次进入失败，而第一次成功，这通常比普通 blocked 更值得关注，因为它更可能指向 cleanup asymmetry 或 re-entry regression

适合回答的问题：

- cleanup 是否真正释放了 graph/world/body coordination
- 同一条能力路径是否具备可重复进入的稳定性

## 5. 推荐 dogfood 顺序

建议每次推进阶段 `E` 时都按以下顺序回归一次：

1. 打开 playground 并加载模型
2. 选中一个对象
3. 运行 `Run Unsupported Sweep`
4. 运行 `Run Selection Lifecycle Sweep`
5. 运行 `Run Repeatability Sweep`
6. 检查 `Recent Issues / Recent Events / Scenario Steps`
7. 再决定是继续补消费层，还是回到某条能力线深化 manager 语义

## 6. 当前价值

这意味着阶段 `E` 现在已经不只是 manager 内部 runtime coordination 的“实现完成”，还具备了：

- 可真实消费的 facade 入口
- 可复现的 playground dogfood
- 可解释的 blocked / degraded / failed 观察语义

下一步如果继续留在阶段 `E`，优先建议是：

- 继续把 playground scenario 收口成更正式的 example / guide
- 视 dogfood 反馈回到单条能力线深化 richer runtime semantics

## 7. 当前实现落点

为了避免 `App.vue` 持续膨胀，当前阶段 `E` dogfood 的实现已经拆成两层：

- `apps/playground/src/phase-e-dogfood.ts`
  - 负责 sample registration、runtime label formatting，以及 selection 驱动的 TSL / Physics 预处理。
- `apps/playground/src/phase-e-scenarios.ts`
  - 负责 `Unsupported Sweep`、`Selection Lifecycle Sweep`、`Repeatability Sweep` 的 scenario orchestration、step expectation、summary 归纳，以及 scenario registry。

这意味着后续如果继续补第三条 scenario、补 example，或继续细化 blocked / failed 判定，优先应继续落在独立模块，而不是把复杂度重新堆回 `App.vue`。
