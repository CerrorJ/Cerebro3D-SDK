# Cerebro3D-SDK 阶段 E 高级能力清单

## 1. 文档目的

本文档用于把阶段 E 的目标拆成可执行 checklist，帮助团队明确：

- 阶段 E 需要建立哪些高级能力扩展入口
- 当前哪些前置条件已经由阶段 D 提供
- 哪些能力应该先完成稳定骨架，哪些能力应后续再接真实后端实现
- 阶段 E 的验收口径应该如何定义

本文档默认配合以下文档一起使用：

- [cerebro3d-task-plan.md](./cerebro3d-task-plan.md)
- [cerebro3d-phase-d-checklist.md](./cerebro3d-phase-d-checklist.md)
- [cerebro3d-architecture-v2.md](./cerebro3d-architecture-v2.md)
- [standards/cerebro3d-sdk-development-guidelines.md](./standards/cerebro3d-sdk-development-guidelines.md)
- [standards/cerebro3d-error-diagnostics-guidelines.md](./standards/cerebro3d-error-diagnostics-guidelines.md)

## 2. 阶段 E 目标复述

阶段 E 的目标不是立刻把所有 WebGPU 高级能力一次性做完，而是把当前 SDK 从“已支持双后端启动与基础能力分层”继续推进到“已具备高级图形能力稳定入口”的状态。

这一阶段优先解决：

- WebGPU 专属高级能力还没有正式落点
- TSL、Compute、节点后处理仍缺少稳定入口和统一 diagnostics 语义
- 高级能力尚未形成 facade -> kernel -> manager 的统一暴露方式
- 高级能力尚未形成统一的 backend 门槛、降级边界与验收口径

阶段 E 的核心原则应保持为：

- 先做稳定入口，再做真实能力深挖
- 先做 capability-aware 的骨架，再做具体 GPU 实现细节
- 先保证 diagnostics、错误语义和测试契约，再扩真实图形能力
- 不把 WebGPU 专属复杂度直接泄漏给业务侧

## 3. 当前阶段结论

结合当前实现，阶段 E 当前状态建议定义为：

- 阶段 D 主线已完成，可作为阶段 E 的稳定基础
- `TSLManager` 最小骨架已落地
- `ComputeManager` 最小骨架已落地
- `WebGPUPostFXManager` 最小骨架已落地
- `XRManager` 最小骨架已落地
- `PhysicsManager` 尚未开始

因此当前阶段 E 状态建议口径为：

- `E1 TSLManager`：已完成第一笔最小入口骨架
- `E2 ComputeManager`：已完成第一笔最小入口骨架
- `E3 WebGPUPostFXManager`：已完成第一笔最小入口骨架
- `E4 XRManager`：已完成第一笔最小入口骨架
- `E5 PhysicsManager`：未开始
- 阶段 E：已启动，但未完成

## 4. 推荐落地顺序

建议阶段 E 按以下顺序推进：

1. `TSLManager`
2. `ComputeManager`
3. `WebGPUPostFXManager`
4. `XRManager`
5. `PhysicsManager`

原因是：

- `TSLManager` 是 WebGPU 材质路线的正式入口，应先于更复杂的材质绑定落地稳定语义
- `ComputeManager` 是 GPU 粒子、数据预处理和后续 GPU 资源路线的任务入口，适合先做任务管理骨架
- `WebGPUPostFXManager` 依赖前两者带来的 WebGPU 专属能力分支习惯和 diagnostics 语义
- `XRManager` 与 `PhysicsManager` 都属于更高层扩展，依赖更成熟的 runtime 分层和资源/状态管理约束

## 5. 核心模块清单

### 5.1 `TSLManager`

职责：

- 承接 TSL 图或节点材质相关的稳定入口
- 管理图定义的注册、激活、停用和状态快照
- 在 WebGPU 不可用时给出明确 unsupported diagnostics
- 为后续材质系统与 WebGPU 节点路线预留正式落点

当前状态：

- 已完成第一笔最小骨架

当前已落地：

- `engine.tsl.state`
- `engine.tsl.registerGraph(definition)`
- `engine.tsl.unregisterGraph(graphId)`
- `engine.tsl.activateGraph(graphId)`
- `engine.tsl.deactivateGraph(graphId)`
- facade -> kernel -> manager 三层桥接
- backend 不匹配时的结构化错误与 degradation 记录
- manager / kernel / facade 契约测试

当前仍未完成：

- 与 `MaterialManager` 的真实绑定
- 与具体 TSL graph / node material 实现的适配
- 对象级材质替换、回滚与共享图管理
- 更细粒度 capability token，例如 `tsl` 可用性投影

当前验收口径：

- 可以稳定注册/激活/停用 TSL 图定义
- WebGPU 不可用时不会伪激活成功
- diagnostics 能读到 graph 级状态、错误和 degradation

### 5.2 `ComputeManager`

职责：

- 承接 compute 任务注册、执行、状态和 diagnostics
- 在 WebGPU 不可用时给出明确 unsupported diagnostics
- 为 GPU 粒子、数据预处理和后续 GPU 存储通道预留稳定入口

当前状态：

- 已完成第一笔最小骨架

当前已落地：

- `engine.compute.state`
- `engine.compute.registerTask(definition)`
- `engine.compute.unregisterTask(taskId)`
- `engine.compute.runTask(taskId)`
- facade -> kernel -> manager 三层桥接
- backend 不匹配时的结构化错误与 degradation 记录
- manager / kernel / facade 契约测试

当前仍未完成：

- 真正的 GPU compute 执行通道
- compute context 中的 buffer / texture / resource 绑定能力
- 任务取消、并发调度、优先级与批处理策略
- 与后续 GPU 粒子或数据预处理模块的正式联动

当前验收口径：

- 可以稳定注册/执行/注销 compute 任务
- WebGPU 不可用时不会伪执行成功
- diagnostics 能读到 task 级状态、错误和 degradation

### 5.3 `WebGPUPostFXManager`

职责：

- 承接 WebGPU 专属后处理能力
- 与现有 `PostProcessingManager` 的 WebGL / 通用语义分离
- 为节点化后处理和 WebGPU 专属效果预留正式分支

当前状态：

- 已完成第一笔最小骨架

首轮建议：

- 先建立独立 manager 与稳定 facade/kernal 入口
- 先承接 effect 定义注册、启停、状态快照和 diagnostics
- 明确与 `PostProcessingManager` 的职责边界，避免双向污染
- 先不追求立刻替代现有 WebGL composer 路线

首轮验收：

- 已具备 WebGPU 专属 post-FX 独立入口
- unsupported / degraded 语义可通过 diagnostics 观察
- 不会把 composer-only 状态错误投影成 WebGPU 已支持能力

### 5.4 `XRManager`

职责：

- 作为 WebXR 的统一扩展入口
- 承接 XR 会话启动、停止、状态和能力检测

当前状态：

- 已完成第一笔最小骨架

首轮建议：

- 先做 session lifecycle 骨架
- 先建立 capability-aware 入口和 diagnostics
- 先不深入手柄、空间锚点、场景交互等复杂能力

首轮验收：

- XR 能力是否可用有统一读口
- XR 会话启动失败有标准化错误
- XR 生命周期可被 diagnostics 观察

### 5.5 `PhysicsManager`

职责：

- 作为物理引擎适配层的统一入口
- 管理物理世界、刚体同步、更新节拍与销毁

当前状态：

- 未开始

首轮建议：

- 先做抽象层与状态入口
- 先建立 scene object 与 physics body 的最小映射语义
- 先不绑定具体物理引擎实现细节

首轮验收：

- 物理世界具备独立生命周期入口
- physics update 不直接污染现有 render / scene 主链路
- unsupported / disabled 场景有 diagnostics 语义

## 6. 当前完成矩阵

| 能力项 | 当前状态 | 当前结论 |
| --- | --- | --- |
| E1 TSLManager | 已完成第一笔最小骨架 | 已具备 graph 级稳定入口、backend 门槛、diagnostics 与测试契约 |
| E2 ComputeManager | 已完成第一笔最小骨架 | 已具备 task 级稳定入口、backend 门槛、diagnostics 与测试契约 |
| E3 WebGPUPostFXManager | 已完成第一笔最小骨架 | 已具备 effect 级稳定入口、feature gate、diagnostics 与测试契约 |
| E4 XRManager | 已完成第一笔最小骨架 | 已具备 session 级稳定入口、feature gate、diagnostics 与测试契约 |
| E5 PhysicsManager | 未开始 | 后续作为模拟与交互扩展能力接入 |

## 7. 当前验收标准

阶段 E 当前轮次建议至少达到以下最低口径：

- 已具备高级图形扩展正式入口，而不只是架构草图
- `TSLManager` 与 `ComputeManager` 已通过 facade-only 方式稳定对外暴露
- 高级能力在 unsupported backend 下有明确错误和 degradation 语义
- 高级能力状态快照可进入统一 diagnostics 体系
- `packages/core` 类型检查与全量测试继续通过

当前已验证结果：

- `TSLManager` 最小骨架相关定向测试通过
- `ComputeManager` 最小骨架相关定向测试通过
- `WebGPUPostFXManager` 最小骨架相关定向测试通过
- `XRManager` 最小骨架相关定向测试通过
- `pnpm --filter @cerebro3d/core test` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过

## 8. 当前未完成项清单

当前以下内容都不应视为阶段 E 已完成：

- `TSLManager` 与材质层的真实绑定
- `ComputeManager` 的真实 GPU compute 执行通道
- `WebGPUPostFXManager` 独立入口与节点化后处理骨架
- `XRManager` 生命周期骨架
- `PhysicsManager` 生命周期骨架
- 高级能力 capability token 与 feature gate 的进一步系统化
- 高级能力文档、示例与 playground 级 dogfood

## 9. 开发约束

- 阶段 E 继续坚持 facade-only 对外语义
- 不直接把 `three/tsl`、WebGPU compute 细节或底层 renderer 实例作为业务主入口暴露
- 先做稳定骨架，再做真实 GPU 深挖
- 所有高级能力都必须具备 backend 门槛、结构化错误和 diagnostics 记录
- 新能力接入后仍需保证现有 `packages/core` 测试和类型检查可持续通过
- 新能力如暂未真实可用，不得伪装成已完全支持

## 10. 推荐迭代拆分

### E1 轮：高级能力稳定入口骨架

- `TSLManager`
- `ComputeManager`
- facade / kernel / manager 三层桥接
- diagnostics / error / degradation 统一收口

当前结论：

- 本轮已完成

### E2 轮：WebGPU 专属视觉能力入口

- `WebGPUPostFXManager`
- 与 `PostProcessingManager` 职责分离
- WebGPU 节点后处理状态与 diagnostics 骨架

当前结论：

- 本轮已完成

### E3 轮：高级能力真实绑定与平台化扩展

- `TSLManager` 与材质层真实绑定
- `ComputeManager` 与 GPU 资源路线联动
- `XRManager`
- `PhysicsManager`

## 11. 结语

阶段 E 的关键不是“马上把所有高级能力做全”，而是先把高级能力正式纳入 SDK 的稳定架构。

当前 `TSLManager`、`ComputeManager`、`WebGPUPostFXManager` 与 `XRManager` 已经完成第一笔最小骨架，说明阶段 E 主线正在按规划展开。接下来最值得优先推进的，是补 `PhysicsManager` 的最小生命周期入口，并逐步把 `TSL`、`Compute`、`WebGPUPostFX` 从“稳定入口”推进到“真实能力绑定”。

## 12. 2026-04-28 XR Runtime Coordination Update

- `XRManager` 已在第一笔 `session/capability` 真实绑定之上，继续完成首轮 `runtimeBindings` 受控协同。
- 当前 XR 已具备：
  - `session.runtimeBindings` 定义与状态快照
  - `reference-space / input-source / hit-test` 等 runtime 绑定语义
  - capability `coordinate / decoordinate` 生命周期
  - start/stop/failure rollback 中的 runtime coordination 编排
  - runtime binding validation / structured error / diagnostics / tests
- 因此 `E4 XRManager` 的最新口径应更新为：
  - 已完成第一笔真实 `session/capability` 绑定
  - 已完成首轮更深层 WebXR runtime coordination
- 当前下次开始节点建议切换为：
  - `WebGPUPostFXManager` 与通用 `PostProcessingManager` 的更深层协同编排边界
- 最新验证结果：
  - `pnpm --filter @cerebro3d/core run typecheck` 通过
  - `pnpm --filter @cerebro3d/core test` 通过
  - `26` 个测试文件、`199` 个测试全部通过

## 13. 2026-04-28 WebGPU PostFX Coordination Update

- `WebGPUPostFXManager` 已在第一笔 `effect/pipeline` 真实绑定之上，继续完成首轮与通用 `PostProcessingManager` 的受控协同。
- 本轮新增的稳定语义边界：
  - effect 可声明 `postProcessingBindings`
  - 仅通过通用 post-processing 稳定 API 做 coordination，不暴露 composer / render graph / renderer 内部对象
  - 支持的首轮 binding kind 包括：
    - `enabled`
    - `quality-profile`
    - `resolution-strategy`
    - `resolution-scale`
    - `output-style`
    - `tone-mapping`
    - `tone-mapping-exposure`
    - `output-color-space`
- 本轮已补齐的 runtime 约束：
  - effect 启用阶段会先预留共享 post-processing coordination surface，避免并发 owner race
  - coordination 失败会按 `previousValue` 逆序回滚
  - disable / dispose 会做对称 decoordinate
  - diagnostics / structured error / manager-kernel-facade tests 已同步覆盖
- 因此 `E3 WebGPUPostFXManager` 的最新口径应更新为：
  - 已完成第一笔真实 `effect/pipeline` 绑定
  - 已完成首轮与通用 `PostProcessingManager` 的 runtime coordination
- 当前下次开始节点建议更新为：
  - 优先转到 `PhysicsManager` 更深层 runtime 协同
  - 或在保持 facade-only 与稳定语义边界前提下，继续深化 `WebGPUPostFXManager` 的 coordination 能力
- 最新验证结果：
  - `pnpm --filter @cerebro3d/core run typecheck` 通过
  - `pnpm --filter @cerebro3d/core test` 通过
  - `26` 个测试文件、`201` 个测试全部通过

## 14. 2026-04-28 Physics Runtime Coordination Update

- `PhysicsManager` 已在第一笔 `world/backend` 真实绑定之上，继续完成首轮 `world/body` runtime coordination。
- 本轮新增的稳定语义边界：
  - `PhysicsBodyDefinition` 支持可选 `coordinate / decoordinate` 生命周期
  - world 启动时会受控解析 scene object -> physics body 的 runtime 映射
  - `PhysicsWorldStartContext / StepContext / StopContext` 增加 `runtimeBindings`
  - `PhysicsState / PhysicsWorldSnapshot / PhysicsBodySnapshot` 增加 runtime binding 级状态快照
- 本轮已补齐的 runtime 约束：
  - body runtime binding 会在 `startWorld()` 中先解析并预留，再进入 backend acquire 后的协调阶段
  - start 失败会逆序 `decoordinate` 并回滚 backend claim
  - `stepWorld()` 会刷新 body transform runtime snapshot
  - `stopWorld()` / `dispose()` 会对称执行 `decoordinate`
  - scene object 不可解析、body coordination 失败都已进入 structured error / diagnostics / tests
- 因此 `E5 PhysicsManager` 的最新口径应更新为：
  - 已完成第一笔真实 `world/backend` 绑定
  - 已完成首轮 `world/body` runtime coordination
- 当前下次开始节点建议更新为：
  - 回到 `TSLManager` 或 `ComputeManager`，推进它们从“真实绑定”继续走向更深层 runtime coordination
  - 或补阶段 E 的示例 / 文档 / playground dogfood，开始消费这批稳定入口
- 最新验证结果：
  - `pnpm --filter @cerebro3d/core run typecheck` 通过
  - `pnpm --filter @cerebro3d/core test` 通过
  - `26` 个测试文件、`203` 个测试全部通过

## 15. 2026-04-28 TSL Runtime Coordination Update

- `TSLManager` 已在第一笔 `graph/material` 真实绑定之上，继续完成首轮 `graph/object` runtime coordination。
- 本轮新增的稳定语义边界：
  - `TSLGraphDefinition` 支持可选 `runtimeBindings`
  - `TSLGraphDefinition` 支持可选 `coordinate / decoordinate` 生命周期
  - `TSLGraphActivationContext / DeactivationContext` 增加受控 `materialBindings / runtimeBindings` 快照
  - `TSLState / TSLGraphSnapshot` 增加 runtime binding 级状态快照与计数
- 本轮已补齐的 runtime 约束：
  - graph 激活时会先解析并预留 object owner，再进入 runtime coordination 与 graph activation
  - material binding 与 runtime binding 共享 object owner 冲突边界，避免跨 graph 抢占
  - runtime binding resolve 失败与 activation 失败都能对称释放 owner claim
  - deactivate / dispose 会对称执行 `decoordinate`
  - scene object transform 快照、binding rollback、structured error、diagnostics、manager-kernel-facade tests 已同步覆盖
- 因此 `E1 TSLManager` 的最新口径应更新为：
  - 已完成第一笔真实 `graph/material` 绑定
  - 已完成首轮 `graph/object` runtime coordination
- 当前下次开始节点建议更新为：
  - 优先切到 `ComputeManager`，继续从 `resource/task` 真实绑定推进到更深层 runtime coordination
  - 或开始补阶段 E 的示例 / playground dogfood，让 `TSL / Compute / PostFX / XR / Physics` 的稳定入口先被消费一轮
- 最新验证结果：
  - `pnpm --filter @cerebro3d/core run typecheck` 通过
  - `pnpm --filter @cerebro3d/core test` 通过
  - `26` 个测试文件、`204` 个测试全部通过

## 16. 2026-04-28 Compute Runtime Coordination Update

- `ComputeManager` 已在第一笔 `resource/task` 真实绑定之上，继续完成首轮 `task/runtimeBindings` coordination。
- 本轮新增的稳定语义边界：
  - `ComputeTaskDefinition` 支持可选 `runtimeBindings`
  - `ComputeTaskDefinition` 支持可选 `coordinate / decoordinate` 生命周期
  - `ComputeTaskRunContext` 增加受控 `runtimeBindings` 快照
  - `ComputeState / ComputeTaskSnapshot` 增加 runtime binding 级状态快照与计数
- 本轮已补齐的 runtime 约束：
  - task 运行流程升级为：`resolve resource bindings -> resolve runtime bindings -> acquire -> coordinate -> run -> decoordinate -> release`
  - runtime binding 只暴露稳定资源运行时视图，不暴露 GPU buffer / texture 实例
  - 当前首轮 runtime binding kind 覆盖：
    - `buffer-range`
    - `texture-region`
  - 资源种类不匹配、非法 range / region、协调失败都已进入 structured error / diagnostics / tests
  - task 失败与 runtime binding resolve/coordination 失败都能对称释放 claim
- 因此 `E2 ComputeManager` 的最新口径应更新为：
  - 已完成第一笔真实 `resource/task` 绑定
  - 已完成首轮 `task/runtimeBindings` coordination
- 当前下次开始节点建议更新为：
  - 开始补阶段 E 的示例 / playground / dogfood，让 `TSL / Compute / PostFX / XR / Physics` 的稳定入口先跑一轮真实消费
  - 或回头继续深化某一条能力线的更细粒度冲突策略与 richer runtime 语义
- 最新验证结果：
  - `pnpm --filter @cerebro3d/core run typecheck` 通过
  - `pnpm --filter @cerebro3d/core test` 通过
  - `26` 个测试文件、`205` 个测试全部通过

## 17. 2026-04-28 Phase E Playground Dogfood Update

- `apps/playground` 已补上阶段 E 的第一轮消费层入口，不再只覆盖 B / C / D facade。
- 本轮新增的 dogfood 范围：
  - `TSL`：基于当前选中对象的 sample graph 激活 / 停用入口。
  - `Compute`：sample resource / task / runtimeBindings 运行入口。
  - `WebGPU PostFX`：sample pipeline / effect enable / disable 入口。
  - `XR`：sample capability / session start / stop 入口。
  - `Physics`：sample backend / world / body start / step / stop 入口。
- 这轮消费层继续坚持：
  - facade-only，不向 playground 暴露底层 runtime 对象。
  - feature gate / backend mismatch / API unavailable 时仍走结构化错误与 diagnostics 语义。
  - 选中对象绑定只用于 `TSL / Physics` 这类确实需要 scene object runtime binding 的能力。
- 同步补齐的工程收口：
  - `apps/playground/README.md` 已从 Vite 模板替换为真实接入说明。
  - 修复了 `playground build` 暴露出的两处 `CapabilityManager` 空值守卫和一处 `ComputeManager` 无用参数问题。
- 这轮最新验证结果：
  - `pnpm --filter playground run build` 通过
  - `pnpm --filter @cerebro3d/core run typecheck` 通过
  - `pnpm --filter @cerebro3d/core test` 通过
  - `26` 个测试文件、`205` 个测试全部通过
- 因此阶段 E 的当前口径应更新为：
  - manager 侧第二层 runtime coordination 已形成统一模式
  - playground dogfood 已启动，可以开始基于真实消费反馈继续收敛 richer semantics / finer-grained conflict strategy

## 18. 2026-04-28 Phase E Playground Scenario Update

- `apps/playground` 已在手工按钮之上继续补齐“预设验证流”：
  - `Run Unsupported Sweep`
  - `Run Selection Lifecycle Sweep`
- 当前这两类 scenario 的目的分别是：
  - 快速复现 `Compute / WebGPU PostFX / XR` 在当前 backend / API 条件下的支持或退化路径
  - 快速复现 `TSL / Physics` 基于选中对象的 runtime lifecycle
- 同步补齐的消费层观察面包括：
  - `Recent Issues`：聚合阶段 E 五条能力线的 degradation / error
  - `Recent Events`：聚合阶段 E 五条能力线的 recent runtime event
  - `Scenario Steps`：按 step 记录预设流里的 passed / blocked / failed 结果
- 这意味着阶段 E 的 playground dogfood 已从“可以手工点”推进到了“可以稳定复现实验路径”。
- 本轮最新验证结果：
  - `pnpm --filter playground run build` 通过
  - `pnpm --filter @cerebro3d/core run typecheck` 通过
  - `pnpm --filter @cerebro3d/core test` 通过
  - `26` 个测试文件、`205` 个测试全部通过

## 19. 2026-04-28 Phase E Playground Interpretation Update

- `apps/playground` 的阶段 `E` dogfood 面板继续从“能触发 scenario”收口到“能解释 scenario 结果”：
  - 为 `Unsupported Sweep` 与 `Selection Lifecycle Sweep` 增加 scenario expectation
  - 为 scenario steps 增加 per-step expectation，明确区分“设计内 blocked”与“真正 failed”
  - 为 scenario 增加整体结论卡，聚合 `passed / blocked / failed` 结果
- 同步补齐了阶段 `E` 的观察语义说明：
  - 在 playground 面板中增加 `blocked / degraded / failed` interpretation guide
  - 新增文档 `docs/zh/cerebro3d-phase-e-playground-dogfood-guide.md`
- 这意味着阶段 `E` 的消费层已经从：
  - “可手工触发能力”
  - 推进到“可复现实验路径”
  - 再推进到“可解释实验结果”
- 当前更合适的下次开始节点：
  - 继续基于 dogfood 反馈，把 playground scenario 沉淀成更正式的 example / usage guide
  - 或选择单条能力线，基于已观察到的 blocked / degraded / failed 反馈继续深化 richer runtime semantics

## 20. 2026-04-28 Phase E Playground Scenario Module Update

- `apps/playground` 的阶段 `E` scenario 逻辑继续从页面脚本中抽离：
  - 新增 `apps/playground/src/phase-e-scenarios.ts`
  - 把 `Unsupported Sweep` 与 `Selection Lifecycle Sweep` 的 orchestration、step expectation、summary aggregation 从 `App.vue` 独立出来
- 当前拆分后的职责边界：
  - `phase-e-dogfood.ts`
    - sample registration
    - TSL / Physics selection preflight
    - runtime label formatting
  - `phase-e-scenarios.ts`
    - scenario execution
    - blocked / failed interpretation
    - scenario result summarization
  - `App.vue`
    - 只负责状态承接、按钮入口与 UI 呈现
- 这次收口的意义是：
  - 阶段 `E` 的 playground 已经不只是“有能力入口”，也不只是“有可解释结果”，而是开始形成可持续扩展的消费层结构
  - 后续无论继续补第三条 scenario，还是把现有 scenario 沉淀成正式 example，都不必再把复杂度继续堆回页面组件

## 21. 2026-04-28 Phase E Playground Scenario Registry Update

- `apps/playground` 的阶段 `E` scenario 继续从“模块化”推进到“注册式 example 入口”：
  - `phase-e-scenarios.ts` 新增 scenario registry 定义
  - `App.vue` 改为通过 registry 渲染 scenario action cards，而不是硬编码按钮
- 本轮新增了第三条更偏回归验证的预设流：
  - `Run Repeatability Sweep`
  - 目标是验证 `TSL / Physics` sample coordination 在一次 cleanup 之后，是否还能再次进入同一条 runtime path
- 这条新 scenario 的价值在于：
  - 它不仅判断“当前支不支持”，也判断“cleanup 之后还能不能稳定重入”
  - 如果第一次进入成功而第二次进入失败，这比普通 blocked 更接近 cleanup asymmetry / re-entry regression 信号
- 因此当前阶段 `E` playground 的消费层已经形成三层收口：
  - 有能力入口
  - 有可解释结果
  - 有可扩展的 scenario registry / example 结构

## 22. 2026-04-28 Phase E Recommended Suite Update

- `apps/playground` 的阶段 `E` scenario registry 继续新增一个更正式的回归入口：
  - `Run Recommended Suite`
  - 按顺序串联：
    - `Unsupported Sweep`
    - `Selection Lifecycle Sweep`
    - `Repeatability Sweep`
- 这条 suite 的价值是：
  - 不再只提供“单条 scenario”按钮
  - 而是提供一个默认可执行的阶段 `E` 标准回归路径
  - 适合作为后续 example / demo / dogfood 验证的统一入口
- 当前消费层结构进一步收口为：
  - scenario registry
  - single-scenario execution
  - recommended-suite execution
  - UI-based result interpretation

## 23. 2026-04-28 Phase E Scenario Dispatch Update

- `phase-e-scenarios.ts` 继续从“有 registry”推进到“registry 可直接调度执行”：
  - 新增按 `scenario id` 获取 running state 的入口
  - 新增按 `scenario id` 直接执行 scenario 的统一入口
- `App.vue` 因此不再维护 scenario 分支逻辑：
  - 页面只负责读取 registry
  - 读取 running state
  - 调用统一 runner
- 这次收口的意义是：
  - playground 已经不只是“页面里能点”
  - 而是开始具备可被后续 example / demo module / 自动化回归复用的执行层接口

## 24. 2026-04-28 Phase E Scenario History Update

- `apps/playground` 的阶段 `E` scenario 面板继续补了一层消费侧观察能力：
  - 保留最近几次 scenario / suite 的 summary history
  - 每条历史记录同时展示：
    - scenario title
    - summary detail
    - `passed / blocked / failed / total` counts
    - timestamp
- 这层能力的意义是：
  - 不再只看“当前一次运行结果”
  - 开始能在 playground 中直接对照最近几次回归信号
  - 更适合作为后续 demo / dogfood / 手工回归的日常观察面板

## 25. 2026-04-28 Phase E Scenario Report Snapshot Update

- `phase-e-scenarios.ts` 继续补齐了更正式的消费层输出结构：
  - `PhaseEScenarioRunRecord`
  - `PhaseEScenarioReportSnapshot`
  - 基于当前结果与最近历史生成结构化 report snapshot 的 helper
- `apps/playground` 当前也会直接展示这份 report snapshot 预览：
  - 便于人工查看
  - 也为后续 example / demo module / 自动化回归复用打底
- 这意味着阶段 `E` dogfood 的消费层已经不只是在“展示当前状态”，而是开始生成可复用的结构化运行报告

## 26. 2026-04-28 Phase E Scenario Report Export Update

- `apps/playground` 的 scenario report 继续从“可预览”推进到“可带出”：
  - 支持复制 report JSON
  - 支持复制文本摘要
  - 支持下载 report JSON 文件
- 这层能力的价值是：
  - 手工 dogfood 结果可以直接沉淀到外部记录
  - 后续 example / demo / 自动化消费可以直接复用这套导出结果
  - playground 开始具备更完整的“运行 -> 观察 -> 导出”闭环

## 27. 2026-04-29 Phase E Report Export Module Update

- `apps/playground` 的 report export 继续从“页面内联导出”推进到“独立导出模块”：
  - 新增 `apps/playground/src/phase-e-report.ts`
  - 统一封装：
    - JSON export
    - text summary export
    - markdown export
    - file naming
- `App.vue` 现在只负责：
  - 调用统一 serializer
  - 调用统一 copy / download 入口
  - 展示 report preview
- 本轮新增的 markdown 价值是：
  - 更适合直接沉淀到文档、issue、handoff 或外部记录
  - 让 Phase E dogfood 产物更接近正式 example/demo 输出

## 28. 2026-04-29 Phase E Dogfood Report Context Update

- `phase-e-report.ts` 继续从“scenario report export”推进到“完整 dogfood report export”：
  - 导出内容现在同时包含：
    - scenario report snapshot
    - backend / features / selection / runtime labels
    - recent diagnostics summary
- `App.vue` 当前也已经同步把消费层口径切到 `Dogfood Report`：
  - report preview 直接预览完整 dogfood snapshot
  - copy / download 入口统一走 dogfood serializer
  - 下载入口已覆盖 `JSON / text / markdown`
- 这层升级的意义是：
  - 导出的不再只是“某次 scenario 运行结果”
  - 而是更接近真正可沉淀的阶段 `E` dogfood 报告
  - 后续无论接 example、demo module 还是外部记录，都更容易复用

## 29. 2026-04-29 Phase E Suite Export Shortcut Update

- `apps/playground` 当前继续把阶段 `E` dogfood 从“可单独运行 suite + 手动导出 report”推进到“可一键回归并带出报告”：
  - 新增 `Run Suite + Copy Markdown`
  - 新增 `Run Suite + Download Markdown`
- 这层收口的意义是：
  - 推荐回归路径与 dogfood report 导出已经可以串成一次操作
  - 更接近后续 example / demo / handoff 的标准消费入口

## 30. 2026-04-29 Phase E Dogfood Session Module Update

- `apps/playground` 当前继续把阶段 `E` dogfood 从“页面内承接运行状态”推进到“独立 session 执行层”：
  - 新增 `apps/playground/src/phase-e-dogfood-session.ts`
  - 统一封装：
    - runtime context 组装
    - scenario history 截断策略
    - current report snapshot 构造
    - scenario/suite 运行后产出 dogfood report session
- `App.vue` 因此继续收口为：
  - 负责触发执行
  - 负责承接 UI 状态
  - 负责 copy / download 等界面动作
- 这层升级的意义是：
  - Phase E dogfood 已开始具备更正式的 example / demo execution surface
  - 后续若接自动化回归或外部 demo module，不必再从页面组件里回收执行逻辑

## 31. 2026-04-29 Phase E Dogfood Action Registry Update

- `apps/playground` 当前继续把阶段 `E` dogfood 从“report 区域硬编码按钮”推进到“注册式 action plan”：
  - 新增 `apps/playground/src/phase-e-dogfood-actions.ts`
  - 统一封装：
    - suite shortcut action
    - report copy action
    - report download action
    - action id -> operation / report format / optional scenario pre-run 的 plan 映射
- `App.vue` 因此继续收口为：
  - 通过 action registry 渲染 report action cards
  - 通过统一 action executor 执行 copy / download / suite shortcut
- 这层升级的意义是：
  - report 区域已经开始具备更正式的 example / demo quick-action surface
  - 后续继续补更多 dogfood/export 快捷流时，不必回到页面里继续堆按钮分支

## 32. 2026-04-29 Phase E Dogfood Workflow Manifest Update

- `apps/playground` 当前继续把阶段 `E` dogfood 从“已有 scenario registry + action registry”推进到“标准 workflow manifest”：
  - 新增 `apps/playground/src/phase-e-dogfood-workflows.ts`
  - 统一封装：
    - 推荐回归流
    - runtime support probe 流
    - selection lifecycle 验证流
    - repeatability 验证流
    - workflow -> 主入口按钮文案 / 预期信号 / 步骤说明 的映射
- `App.vue` 因此继续收口为：
  - 通过 workflow manifest 渲染标准入口
  - 通过统一 workflow executor 复用既有 scenario/action 执行层
- 这层升级的意义是：
  - Phase E dogfood 已开始具备更正式的 example / demo / handoff workflow surface
  - 后续继续扩展标准消费路径时，不必把流程说明和入口分散回页面逻辑

## 33. 2026-05-12 Phase E Dogfood Artifact Catalog Update

- `apps/playground` 当前继续把阶段 `E` dogfood 从“标准 workflow manifest”推进到“可消费 artifact catalog”：
  - `apps/playground/src/phase-e-dogfood-artifacts.ts` 已进入页面消费面
  - artifact 定义把 workflow、action、目标受众、使用场景与报告内容绑定在一起
  - 当前覆盖：
    - recommended handoff markdown
    - recommended archive markdown
    - automation JSON snapshot
    - quick status summary
- `App.vue` 现在通过 artifact registry 渲染 `Example Artifacts` 区域，并复用既有 action executor 执行 copy / download / suite shortcut。
- 本轮意义是：
  - Phase E dogfood 的产物不再只是“有报告按钮”，而是有了面向 example / demo / handoff / automation 的稳定消费目录
  - 后续继续补正式 demo 或自动化回归时，可以优先扩展 artifact catalog，而不是回到页面里硬编码导出入口

## 34. 2026-05-12 Compute Runtime Range Semantics Update

- `ComputeManager` 当前继续从首轮 `task/runtimeBindings` coordination 推进到更细粒度 runtime 视图校验：
  - `buffer-range` 现在会校验 `byteOffset / byteLength` 必须是整数范围
  - 当资源声明了 `size` 时，`buffer-range` 不得越过资源边界
  - 未显式声明 `byteLength` 时，会按 `resource.size - byteOffset` 推导剩余可用范围，而不是无条件使用完整资源大小
  - `texture-region` 现在会校验 `origin / size` 均为整数区域，避免浮点 region 进入 runtime coordination
- 本轮继续保持：
  - 不暴露底层 GPU buffer / texture 实例
  - 非法 runtime view 走结构化 `RUNTIME_BINDING_FAILED`
  - 失败发生在 acquire / coordinate / run 之前，不留下 active resource claim 或 runtime binding
- 本轮已补定向测试：
  - buffer range 越界时任务不会执行
  - texture region 非整数时任务不会执行
  - active binding 与 active runtime binding 都保持清零

## 35. 2026-05-12 Compute Binding Conflict Semantics Update

- `ComputeManager` 当前继续补齐 task 自身 `resourceBindings` 的冲突边界：
  - 同一 task 中不允许重复绑定同一个 `resourceId`
  - 同一 task 中不允许多个 resource binding 复用同一个 alias
  - 这两类歧义都会在 runtime acquire 之前以结构化 `TASK_BINDING_FAILED` 失败
- 本轮意义是：
  - runtime binding 通过 `resourceAlias` 查找资源时，不再需要承受 task 内部 alias 歧义
  - task 的资源视图在进入 runtime coordination 前已经具备唯一性约束
  - 继续保持 facade-only，不引入底层 GPU 资源细节泄漏
- 本轮已补定向测试：
  - duplicated resource binding 不会进入 task.run
  - duplicated resource alias 不会进入 task.run
  - active binding 与 active runtime binding 都保持清零

## 36. 2026-05-12 Compute Runtime Binding Alias Semantics Update

- `ComputeManager` 当前继续补齐 `runtimeBindings` 自身的命名边界：
  - 同一 task 中不允许多个 runtime binding 复用同一个 alias
  - duplicated runtime binding alias 会在 runtime coordination 之前以结构化 `RUNTIME_BINDING_FAILED` 失败
- 本轮意义是：
  - `runtimeBindings` 的命名视图现在同时具备 `id` 唯一性与 `alias` 唯一性
  - 继续保持 task-local runtime 视图单义，避免后续 richer runtime semantics 复用 alias 时引入歧义
  - 失败仍发生在 acquire / coordinate / run 之前，不留下 active resource claim 或 runtime binding
- 本轮已补定向测试：
  - duplicated runtime binding alias 不会进入 task.run
  - active binding 与 active runtime binding 都保持清零

## 37. 2026-05-12 Compute Texture Metadata Semantics Update

- `ComputeManager` 当前继续补齐 `texture-region` runtime binding 的 texture metadata 约束：
  - `storage-texture` 资源新增 `textureExtent`
  - `ComputeState` / resource binding snapshot / runtime binding snapshot 同步暴露 `textureExtent`
  - `texture-region` 现在要求：
    - 资源必须声明 `format`
    - 资源必须声明有效的 `textureExtent`
    - `origin + size` 不得越过声明的 texture extent
- 本轮意义是：
  - `texture-region` 不再只是“形状像对了就继续跑”，而是有了更接近真实 runtime view 的受控边界
  - facade / diagnostics / dogfood snapshot 现在都能读到 texture extent 语义
  - 非法 texture metadata 或越界 region 会在 coordination 前以结构化 `RUNTIME_BINDING_FAILED` 失败
- 本轮已补定向测试：
  - 缺少 `format` 的 storage-texture 不会进入 task.run
  - 缺少 `textureExtent` 的 storage-texture 不会进入 task.run
  - 越过 texture extent 的 region 不会进入 task.run

## 38. 2026-05-12 Compute Buffer Alignment Semantics Update

- `ComputeManager` 当前继续补齐 `buffer-range` runtime binding 的 buffer metadata 约束：
  - `storage-buffer` 资源新增可选 `bufferAlignment`
  - `ComputeState`、resource binding snapshot、runtime binding snapshot 同步暴露 `bufferAlignment`
  - 当资源声明了 `bufferAlignment` 时：
    - metadata 本身必须是有效的正整数且大于 `1`
    - `byteOffset / byteLength` 都必须满足该 alignment
- 本轮意义是：
  - `buffer-range` 不再只做“整数 + 不越界”校验，也开始承接更贴近真实 runtime view 的对齐语义
  - 对齐要求是 metadata-aware 的，不会强行改写未声明 alignment 的既有调用方
  - 非法 alignment metadata 或 misaligned range 会在 coordination 前以结构化 `RUNTIME_BINDING_FAILED` 失败
- 本轮已补定向测试：
  - 无效 `bufferAlignment` metadata 不会进入 task.run
  - 不满足 alignment 的 `buffer-range` 不会进入 task.run

## 39. 2026-05-12 WebGPU PostFX Binding Naming Semantics Update

- `WebGPUPostFXManager` 当前继续补齐 effect 内部 `postProcessingBindings` 的 naming 边界：
  - 既有 `id` 唯一性约束继续保留
  - 同一 effect 中不允许多个 post-processing binding 复用同一个 alias
  - duplicated alias 会在 post-processing coordination 前以结构化 `POSTPROCESSING_BINDING_FAILED` 失败
- 本轮意义是：
  - `postProcessingBindings` 现在同时具备 `id` 唯一性与 `alias` 唯一性
  - effect 内部的 naming 语义更单义，后续继续扩 richer coordination 语义时不容易把 binding surface 搅混
  - 失败仍发生在 enable 主流程早期，不会留下 active pipeline claim 或 active post-processing binding
- 本轮已补定向测试：
  - duplicated post-processing binding alias 不会进入 effect.enable
  - active binding 与 active post-processing binding 都保持清零

## 40. 2026-05-12 WebGPU PostFX Pipeline Naming Semantics Update

- `WebGPUPostFXManager` 当前继续补齐 effect 内部 `pipelineBindings` 的 naming 边界：
  - 同一 effect 中不允许多个 pipeline binding 复用同一个 alias
  - duplicated pipeline binding alias 会在 pipeline acquire 前以结构化 `EFFECT_BINDING_FAILED` 失败
- 本轮意义是：
  - `pipelineBindings` 当前也具备了明确的 alias 唯一性约束
  - effect 内部的 pipeline naming 与 post-processing binding naming 现在更对称，后续继续扩 richer coordination 语义时更稳
  - 失败仍发生在 enable 主流程早期，不会留下 active pipeline claim 或 active post-processing binding
- 本轮已补定向测试：
  - duplicated pipeline binding alias 不会进入 effect.enable
  - active binding 与 active post-processing binding 都保持清零

## 41. 2026-05-12 WebGPU PostFX Pipeline Stage Contract Update

- `WebGPUPostFXManager` 当前继续补齐 effect 内部 `pipelineBindings` 的 stage contract：
  - 当 binding 显式声明 `stage` 时，必须与已注册 pipeline 的 `stage` 保持一致
  - 若两者不一致，会在 pipeline acquire 之前以结构化 `EFFECT_BINDING_FAILED` 失败
  - 当 binding 省略 `stage` 时，runtime snapshot 与 lifecycle context 继续继承 registered pipeline 的 `stage`
- 本轮意义是：
  - `pipelineBindings` 现在不只是 `pipelineId + alias` 的 naming surface，也开始具备 metadata-aware 的 stage 契约
  - effect authoring 与 registered pipeline metadata 之间的约束更明确，避免把错误 stage 带入 enable 主流程
  - 失败仍发生在 enable 早期，不会留下 active pipeline claim 或 active post-processing binding
- 本轮已补定向测试：
  - 显式 stage mismatch 不会进入 pipeline acquire
  - 省略 stage 的 binding 会继承 registered pipeline stage

## 42. 2026-05-12 WebGPU PostFX Binding Target Uniqueness Update

- `WebGPUPostFXManager` 当前继续补齐 effect 内部 binding surface 的目标唯一性约束：
  - 同一 effect 中不允许多个 `pipelineBindings` 重复命中同一个 `pipelineId`
  - 同一 effect 中不允许多个 `postProcessingBindings` 重复命中同一个 `kind`
  - duplicated pipeline target 会在 acquire 前以结构化 `EFFECT_BINDING_FAILED` 失败
  - duplicated post-processing kind 会在 coordination 前以结构化 `POSTPROCESSING_BINDING_FAILED` 失败
- 本轮意义是：
  - effect binding surface 现在不只是 `id / alias / stage` 更清晰，也避免了“同一目标被多次绑定”的 runtime 歧义
  - `postProcessingBindings` 不再允许同一轮 enable 对同一个 coordination target 重复覆写
  - 失败仍发生在 enable 早期，不会留下 active pipeline claim 或 active post-processing binding
- 本轮已补定向测试：
  - duplicated pipeline target 不会进入 pipeline acquire
  - duplicated post-processing kind 不会进入 effect.enable

## 43. 2026-05-12 Physics Binding Target Uniqueness Update

- `PhysicsManager` 当前继续补齐 world 内部 backend binding / body runtime binding 的目标唯一性约束：
  - 同一 world 中不允许多个 `backendBindings` 重复命中同一个 `backendId`
  - 同一 world 中不允许多个 `backendBindings` 复用同一个 `alias`
  - 同一 world 中不允许多个 body runtime binding 最终解析到同一个 scene object
  - duplicated backend target / alias 会在 backend acquire 前以结构化 `WORLD_BINDING_FAILED` 失败
  - duplicated body runtime target 会在 runtime coordination 前以结构化 `BODY_BINDING_FAILED` 失败
- 本轮意义是：
  - `PhysicsManager` 现在不仅能保证 backend / object 可解析，还能保证 world 内部 binding surface 不会把同一目标重复消费
  - backend binding naming 与 target uniqueness 语义开始更对称，和 `ComputeManager / WebGPUPostFXManager` 的收口风格保持一致
  - 失败仍发生在 start 早期，不会留下 active backend claim 或 active runtime binding
- 本轮已补定向测试：
  - duplicated backend target 不会进入 backend acquire
  - duplicated backend alias 不会进入 backend acquire
  - duplicated body runtime target 不会进入 world.start

## 44. 2026-05-12 TSL Binding Target Uniqueness Update

- `TSLManager` 当前继续补齐 graph 内部 material/runtime binding 的目标唯一性约束：
  - 同一 graph 中不允许多个 `materialBindings` 最终命中同一个 object target
  - 同一 graph 中不允许多个 `runtimeBindings` 重复命中同一个 `id`
  - 同一 graph 中不允许多个 `runtimeBindings` 复用同一个 `alias`
  - 同一 graph 中不允许多个 `runtimeBindings` 最终命中同一个 object target
  - duplicated material target 会在 material binding resolution 阶段以结构化 `GRAPH_BINDING_FAILED` 失败
  - duplicated runtime id / alias / target 会在 runtime binding resolution 阶段以结构化 `RUNTIME_BINDING_FAILED` 失败
- 本轮意义是：
  - `TSLManager` 现在不仅能解析 object target、阻止跨 graph owner 冲突，也开始保证 graph 内部 binding surface 自身不含歧义
  - runtime binding naming 与 target uniqueness 语义开始更完整，对后续 richer runtime metadata 更友好
  - 失败仍发生在 activation 早期，不会留下 total bound object 或 active runtime binding
- 本轮已补定向测试：
  - duplicated material target 不会进入 graph.activate
  - duplicated runtime id 不会进入 graph.activate
  - duplicated runtime alias 不会进入 graph.activate
  - duplicated runtime target 不会进入 graph.activate

## 45. 2026-05-12 Physics Body Mass Metadata Update

- `PhysicsManager` 当前继续补齐 body runtime binding 的 `bodyType / mass` metadata 语义：
  - 当 body 声明 `mass` 时，必须是有限且不小于 `0` 的数值
  - `dynamic` body 现在要求显式声明一个大于 `0` 的 `mass`
  - 非 `dynamic` body 不允许声明正质量
  - 非法 mass metadata 会在 body runtime binding resolution 阶段以结构化 `BODY_BINDING_FAILED` 失败
- 本轮意义是：
  - `PhysicsManager` 现在不只校验 object target 能否解析、world 内部 target 是否重复，也开始约束 body metadata 本身是否符合 runtime 语义
  - `bodyType` 与 `mass` 的 authoring 关系更明确，后续接真实 physics backend 时更不容易把歧义带进 start/step 主流程
  - 失败仍发生在 world start 早期，不会留下 active backend claim 或 active runtime binding
- 本轮已补定向测试：
  - dynamic body 缺少正质量时不会进入 world.start
  - 非 dynamic body 声明正质量时不会进入 world.start
  - 非法 mass metadata 不会进入 world.start

## 46. 2026-05-12 TSL Material Override Metadata Update

- `TSLManager` 当前继续补齐 material binding 的 override metadata 语义：
  - 当 `color` override 存在时，字符串值不能为空白串，数字值必须是有限数
  - 当 `wireframe` override 存在时，必须是布尔值
  - 非法 material override metadata 会在 material binding apply 阶段以结构化 `GRAPH_BINDING_FAILED` 失败
- 本轮意义是：
  - `TSLManager` 现在不只校验 graph 内部 target 是否重复、target 能否解析，也开始约束 override metadata 本身是否满足最小运行时语义
  - material override authoring surface 更明确，能更早阻止空颜色、非有限颜色数值、以及非布尔 wireframe 之类的歧义输入
  - 失败仍发生在 activation 早期，不会留下 total bound object 或 active runtime binding
- 本轮已补定向测试：
  - 空白 color override 不会进入 graph.activate
  - 非法 color override 不会进入 graph.activate
  - 非法 wireframe override 不会进入 graph.activate

## 47. 2026-05-13 TSL Material Color Format Update

- `TSLManager` 当前继续补齐 material binding 的 `color` format contract：
  - 字符串 `color` 会先 trim，再要求满足 `#rgb` 或 `#rrggbb`
  - 非 hex 字符串不再交给底层 Three.js 材质层尝试解析，而是在 apply 阶段以结构化 `GRAPH_BINDING_FAILED` 失败
  - 数字颜色仍沿用有限数约束
- 本轮意义是：
  - material override authoring surface 现在从“非空字符串”推进到“明确 hex profile”
  - TSL graph 的颜色覆盖不再依赖底层颜色解析的宽松行为，后续继续补 profile / color-space 语义会更稳
  - 失败仍发生在 activation 早期，不会留下 total bound object 或 active runtime binding
- 本轮已补定向测试：
  - 带空白的 hex color 会被 trim 后正常应用
  - 非 hex 字符串 color 不会进入稳定材质覆盖

## 48. 2026-05-13 Phase E Metadata Contract Closure Update

- `ComputeManager` 当前继续补齐 storage texture format profile：
  - `texture-region` runtime binding 现在不仅要求存在 `format`，还要求 format 落在受控 storage texture profile 内
  - 非支持 format 会在 coordination 前以结构化 `RUNTIME_BINDING_FAILED` 失败
- `PhysicsManager` 当前继续补齐 body runtime transform contract：
  - body 解析到的 scene object transform 必须全部是有限数
  - scale 必须全部为正数，避免把不可逆或退化 transform 带入 physics runtime coordination
- `WebGPUPostFXManager` 当前继续补齐 pipeline kind/stage contract：
  - `compute` pipeline 只允许 `setup / main`
  - `render` pipeline 只允许 `main / composite`
  - incompatible kind/stage 会在 pipeline acquire 前以结构化 `EFFECT_BINDING_FAILED` 失败
- 本轮意义是：
  - 阶段 E 五条能力线的稳定入口、runtime coordination、命名/目标唯一性、metadata/profile contract 已经形成一轮闭环
  - 当前阶段 E 的剩余工作不再是“入口和契约未完成”，而是更深的真实 backend/provider 接入与正式 examples / 自动化 dogfood
  - 完整 GPU compute、完整 TSL node graph、真实 physics engine adapter、完整 WebXR runtime 深挖应进入下一阶段的真实实现计划
- 本轮已补定向测试：
  - unsupported storage texture format 不会进入 task.run
  - invalid physics transform 不会进入 world.start
  - incompatible WebGPU post-FX pipeline kind/stage 不会进入 pipeline acquire
