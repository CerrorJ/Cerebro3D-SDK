# Codex 下次续接记录

更新时间：2026-04-28

## 1. 当前阶段总览

- 阶段 D 主线已完成，可视为稳定收口。
- 阶段 E 已正式启动，五条高级能力主线都已完成第一轮真实受控绑定。
- 当前最新推进点已经不再是 “是否继续做 D” 或 “是否补 E5 骨架”，而是阶段 E 第二层 runtime coordination 的深化。

当前统一口径：

- `D`：已完成
- `E1 TSLManager`：已完成第一笔真实材质绑定
- `E2 ComputeManager`：已完成第一笔真实 resource/binding 联动
- `E3 WebGPUPostFXManager`：已完成第一笔真实 effect/pipeline 绑定
- `E4 XRManager`：已完成第一笔真实 session/capability 绑定，并补上首轮 runtime coordination
- `E5 PhysicsManager`：已完成第一笔真实 world/backend 绑定
- `E`：已启动，但未完成

## 2. 本轮最新完成内容

本轮围绕 `XRManager` 落地了第二层受控 runtime coordination，核心包括：

- 在 `session/capability` 绑定之上新增 `session/runtimeBindings` 受控语义
- runtime binding 继续坚持 facade-only，不直接暴露底层 WebXR session / renderer / runtime 实例
- 支持 `reference-space`、`input-source`、`hit-test` 等更贴近 WebXR runtime 的协调快照语义
- `XRCapabilityDefinition` 新增 `coordinate` / `decoordinate` 生命周期钩子
- session 启动流程升级为：
  1. resolve capability bindings
  2. acquire capabilities
  3. resolve runtime bindings
  4. coordinate runtime bindings
  5. start session
- session 停止与启动失败回滚流程中补齐 runtime binding 的 reverse decoordinate
- `XRState` / `XRSessionSnapshot` 增加 runtime binding 级诊断快照与计数
- `XRManager` 新增 runtime binding validation / coordination 相关结构化错误码
- `XRManager` / `EngineKernel` / `CerebroEngine` 契约测试同步补齐

## 3. 当前验证状态

当前工作区已验证通过：

- `pnpm --filter @cerebro3d/core run typecheck`
- `pnpm --filter @cerebro3d/core test`

验证结论：

- `packages/core` 当前共 `26` 个测试文件
- 共 `199` 个测试全部通过

如果下次续接前工作区又有代码变化，优先重新执行以上两条命令，再继续推进阶段 E。

## 4. 当前下次开始节点

下次开始节点切换为：

- `WebGPUPostFXManager` 与通用 `PostProcessingManager` 的更深层协同编排边界

不再继续把 “XRManager 与真实 WebXR runtime 的协同边界” 作为下次开始节点，因为这一轮首笔 runtime coordination 已经落地并验通。

### 4.1 推荐最小切入点

建议下一轮最小范围为：

- 在现有 `effect/pipeline` 绑定之上，再补一层更真实的 post-processing runtime coordination
- 明确 `WebGPUPostFXManager` 与通用 `PostProcessingManager` 之间的协同编排上下文
- 保持 facade-only，不直接把底层 post-processing runtime 对象暴露给业务侧
- 补齐 enable / disable / rollback / diagnostics / tests 四线一致

### 4.2 下一轮先不做

- 不直接暴露底层 WebGPU render graph、pass instance 或 renderer 内部对象
- 不做大范围 post-processing 系统重构
- 不把协调层扩展成无边界的逃生口
- 不把尚未真实接入的 runtime 能力伪装成已支持

## 5. 推荐落地顺序

建议下一轮按下面顺序推进：

1. 设计 `effect -> runtime coordination` 的下一层受控语义
2. 在 `WebGPUPostFXManager` 中补 effect 与更真实 post-processing runtime 的协调边界
3. 明确与 `PostProcessingManager` 之间的职责分层和编排上下文
4. 建立最小失败回滚链路
5. 补齐 manager / kernel / facade 三层测试

## 6. 必须继续遵守的架构约束

- 继续坚持 facade-only，对外只暴露业务语义入口
- manager 不直接把底层 Three.js / WebXR / WebGPU / 未来物理引擎实例泄漏给业务侧
- 所有高级能力都必须带 feature gate
- 所有 unsupported / disabled / degraded 场景都必须进入 diagnostics
- 错误继续走结构化错误语义，不写散乱字符串异常
- capability summary、diagnostics snapshot、facade getter 三层语义必须一致
- 新能力接入后不得破坏阶段 D 已收口的 backend lifecycle / fallback / recovered diagnostics 契约

## 7. 当前阶段 E 结论

- `TSLManager`、`ComputeManager`、`WebGPUPostFXManager`、`XRManager`、`PhysicsManager` 已全部完成首轮真实受控绑定
- `XRManager` 已进一步完成首轮 runtime coordination，从“稳定入口”推进到了“受控 runtime 协同”
- 阶段 E 当前最值得继续推进的下一条主线，是 `WebGPUPostFXManager` 与通用 post-processing 编排层之间的协同边界

## 8. 续接前优先参考文档

- `docs/zh/cerebro3d-phase-e-checklist.md`
- `docs/zh/cerebro3d-task-plan.md`
- `docs/zh/cerebro3d-architecture-v2.md`
- `docs/zh/standards/cerebro3d-sdk-development-guidelines.md`
- `docs/zh/standards/cerebro3d-error-diagnostics-guidelines.md`

其中最重要的现实状态文档仍然是：

- `docs/zh/cerebro3d-phase-e-checklist.md`

## 9. 一句话续接指令

下次从 `WebGPUPostFXManager` 与通用 `PostProcessingManager` 的更深层协同编排边界开始，在不破坏 facade-only、feature gate、diagnostics 与测试契约的前提下，继续把阶段 E 从“第一笔真实绑定”推进到“更深层 runtime coordination”。

## 10. 2026-04-28 WebGPU PostFX Coordination Follow-up

- 本轮已完成：
  - `WebGPUPostFXManager` 对通用 `PostProcessingManager` 的首轮 runtime coordination
  - `postProcessingBindings` 稳定语义、owner conflict 控制、失败回滚与 disable/decorodinate 对称收口
  - `manager / kernel / facade` 三层测试同步补齐
- 当前推荐口径：
  - `E3 WebGPUPostFXManager` 已从“第一笔真实 effect/pipeline 绑定”推进到“首轮 post-processing coordination”
  - `XRManager` 与 `WebGPUPostFXManager` 都已经进入“更深层 runtime coordination”阶段
- 当前下次开始节点改为二选一：
  - 优先切到 `PhysicsManager` 的更深层 runtime 协同，继续补 world/body/runtime 侧的真实编排边界
  - 如果仍保持在 `E3`，则继续深化 `WebGPUPostFXManager` 的多语义协同与更细粒度冲突策略，但仍不能泄露底层 runtime 对象
- 本轮已验通：
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `26` 个测试文件、`201` 个测试全部通过

## 11. 2026-04-28 Physics Runtime Coordination Follow-up

- 本轮已完成：
  - `PhysicsManager` 对 `scene object -> physics body` 的首轮 runtime coordination
  - `PhysicsBodyDefinition.coordinate / decoordinate` 生命周期
  - `start / step / stop / dispose / rollback` 中的 body runtime binding 编排
  - `manager / kernel / facade` 三层测试同步补齐
- 当前推荐口径：
  - `E5 PhysicsManager` 已从“第一笔真实 world/backend 绑定”推进到“首轮 world/body runtime coordination”
  - `XRManager`、`WebGPUPostFXManager`、`PhysicsManager` 都已经进入“更深层 runtime coordination”阶段
- 当前下次开始节点建议改为二选一：
  - 回到 `TSLManager` 或 `ComputeManager`，继续把它们从“真实绑定”推进到更深层 runtime coordination
  - 或开始补阶段 E 的文档、示例、playground dogfood，让这些稳定入口先被消费一轮
- 本轮已验通：
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `26` 个测试文件、`203` 个测试全部通过

## 12. 2026-04-28 TSL Runtime Coordination Follow-up

- 本轮已完成：
  - `TSLManager` 对 `graph/object` 的首轮 runtime coordination
  - `runtimeBindings` 稳定语义与 `coordinate / decoordinate` 生命周期
  - `material binding` 与 `runtime binding` 共用 object owner 冲突边界
  - `activation / deactivate / dispose / resolve failure rollback` 中的对称释放链路
  - `manager / kernel / facade` 三层测试同步补齐
- 当前推荐口径：
  - `E1 TSLManager` 已从“第一笔真实 graph/material 绑定”推进到“首轮 graph/object runtime coordination”
  - `TSLManager`、`XRManager`、`WebGPUPostFXManager`、`PhysicsManager` 都已经进入“更深层 runtime coordination”阶段
- 当前下次开始节点建议改为二选一：
  - 优先切到 `ComputeManager`，继续从 `resource/task` 真实绑定推进到更深层 runtime coordination
  - 或开始补阶段 E 的示例、playground、dogfood，让这批稳定入口先跑一轮真实消费
- 本轮已验通：
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `26` 个测试文件、`204` 个测试全部通过

## 13. 2026-04-28 Compute Runtime Coordination Follow-up

- 本轮已完成：
  - `ComputeManager` 对 `task/runtimeBindings` 的首轮 runtime coordination
  - `runtimeBindings` 稳定语义与 `coordinate / decoordinate` 生命周期
  - `buffer-range / texture-region` 两类首轮受控 compute runtime 视图
  - `resolve / acquire / coordinate / run / reverse decoordinate / release` 对称执行链路
  - `manager / kernel / facade` 三层测试同步补齐
- 当前推荐口径：
  - `E2 ComputeManager` 已从“第一笔真实 resource/task 绑定”推进到“首轮 task/runtimeBindings coordination”
  - `TSLManager`、`ComputeManager`、`XRManager`、`WebGPUPostFXManager`、`PhysicsManager` 都已经进入“更深层 runtime coordination”阶段
- 当前下次开始节点建议改为二选一：
  - 开始补阶段 E 的示例、playground、dogfood，让这批稳定入口先跑一轮真实消费
  - 或回头继续深化某一条能力线的 richer runtime 语义与更细粒度冲突策略
- 本轮已验通：
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `26` 个测试文件、`205` 个测试全部通过

## 14. 2026-04-28 Phase E Playground Dogfood Follow-up

- 本轮已完成：
  - `apps/playground` 接入阶段 E 的第一轮 dogfood 面板与遥测摘要
  - 自动注册 sample `TSL / Compute / WebGPU PostFX / XR / Physics` 定义
  - 通过稳定 facade 直接驱动 activate / run / enable / start / step / stop
  - `playground build` 暴露出的 `CapabilityManager` / `ComputeManager` 编译问题已顺手修复
- 当前推荐口径：
  - 阶段 E 已不只是 manager 侧 runtime coordination，消费层验证也已经启动
  - 现在可以基于真实 dogfood 反馈继续判断是深化 richer runtime semantics，还是补更细粒度 conflict strategy
- 当前下一次开始节点建议改为二选一：
  - 优先继续补 playground / docs / examples，把阶段 E 的稳定入口再真实消费一轮
  - 或回到某一条能力线，基于 dogfood 反馈继续深化第二层 coordination 细节
- 如果继续先做消费层，建议优先顺序：
  1. 给 playground 的 Phase E 面板补更多 diagnostics 可视化与状态说明
  2. 视情况补一份更聚焦的 example / usage doc
  3. 再决定是否需要把 sample 注册逻辑抽成更正式的 demo scenario
- 本轮已验通：
  - `pnpm --filter playground run build`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `26` 个测试文件、`205` 个测试全部通过

## 15. 2026-04-28 Phase E Playground Scenario Follow-up

- 本轮已完成：
  - `apps/playground` 在手工 Phase E 按钮之上补了两条预设验证流：
    - `Run Unsupported Sweep`
    - `Run Selection Lifecycle Sweep`
  - 新增 `Scenario Steps` 面板，逐步记录 passed / blocked / failed
  - 新增 `Recent Issues / Recent Events` 聚合视图，直接观察阶段 E 五条能力线的 diagnostics 轨迹
- 当前推荐口径：
  - 阶段 E 的 playground dogfood 已经可以稳定复现实验路径，不再只是人工单点验证
  - 下一步可以开始基于这些 scenario 的反馈，挑一条能力线继续收敛 richer runtime semantics 或 finer-grained conflict strategy
- 如果继续优先做消费层，建议顺序：
  1. 把 scenario 结果抽成更正式的 example / guide
  2. 视情况补“如何解读 degraded / unsupported”说明
  3. 再决定是否把 scenario 注册逻辑抽成独立 demo module
- 本轮已验通：
  - `pnpm --filter playground run build`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `26` 个测试文件、`205` 个测试全部通过
