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
