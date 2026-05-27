# Codex 下次续接记录

更新时间：2026-05-14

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

## 16. 2026-05-12 Phase E Dogfood Artifact Catalog Follow-up

- 本轮已完成：
  - 将既有 `phase-e-dogfood-artifacts.ts` 正式接入 `apps/playground` 页面
  - 新增 `Example Artifacts` 消费面，按 artifact 展示目标受众、使用场景、关联 workflow/action 与报告内容
  - artifact 执行复用既有 action executor，因此不会重新分叉 copy / download / suite shortcut 逻辑
  - 同步更新 `docs/zh/cerebro3d-phase-e-playground-dogfood-guide.md` 与 `docs/zh/cerebro3d-phase-e-checklist.md`
- 当前推荐口径：
  - 阶段 E 的 playground dogfood 已从 scenario / workflow / report 继续推进到 artifact catalog
  - 现在已经具备面向 example、demo、handoff、automation 的稳定消费目录
- 当前下一次开始节点建议：
  - 继续围绕消费层做最小闭环时，可优先补正式 example 文档，直接引用 artifact catalog 的四类产物
  - 或切回单条能力线，基于 dogfood scenario 反馈深化 richer runtime semantics / finer-grained conflict strategy
- 本轮建议验证：
  - `pnpm --filter playground run build`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 17. 2026-05-12 Compute Runtime Range Semantics Follow-up

- 本轮已完成：
  - `ComputeManager` 对 `buffer-range` runtime binding 增加整数与资源边界校验
  - 当 storage-buffer 声明 `size` 时，`byteOffset + byteLength` 不得越界
  - 未显式声明 `byteLength` 时，按 `resource.size - byteOffset` 推导剩余范围
  - `texture-region` runtime binding 现在要求 `origin / size` 均为整数区域
  - 非法 runtime view 继续走结构化 `C3D-COMPUTE-007 / RUNTIME_BINDING_FAILED`
  - 新增 `tests/compute-manager.test.ts` 覆盖 buffer 越界与 texture 非整数 region
- 当前推荐口径：
  - `E2 ComputeManager` 已从首轮 `task/runtimeBindings coordination` 继续推进到更细粒度 runtime view validation
  - 这次仍保持 facade-only，不暴露 GPU buffer / texture 底层实例
- 当前下一次开始节点建议：
  - 继续沿 `ComputeManager` 深化 resource/runtime 视图语义，例如 alias 冲突、重复 resource binding、或 texture extent 元数据
  - 或切回 `TSLManager / WebGPUPostFXManager / PhysicsManager` 做同类更细粒度 runtime validation
- 本轮已验通：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 18. 2026-05-12 Compute Binding Conflict Semantics Follow-up

- 本轮已完成：
  - `ComputeManager` 对 task 内部 `resourceBindings` 增加唯一性约束
  - 同一 task 中重复 `resourceId` 会在 acquire 前以 `C3D-COMPUTE-006 / TASK_BINDING_FAILED` 失败
  - 同一 task 中重复 alias 也会在 acquire 前以 `C3D-COMPUTE-006 / TASK_BINDING_FAILED` 失败
  - 新增 `tests/compute-manager.test.ts` 覆盖 duplicated resource binding 与 duplicated alias
- 当前推荐口径：
  - `E2 ComputeManager` 已从 runtime view validation 继续推进到 task-local binding conflict semantics
  - 现在 `resourceBindings -> runtimeBindings(resourceAlias)` 这条链路的资源视图唯一性更稳定了
- 当前下一次开始节点建议：
  - 继续沿 `ComputeManager` 补 texture extent / format metadata 约束，或 runtime binding alias 唯一性
  - 或转到 `TSLManager / PhysicsManager` 做同类 owner / binding 冲突语义细化
- 本轮已验通：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 19. 2026-05-12 Compute Runtime Binding Alias Semantics Follow-up

- 本轮已完成：
  - `ComputeManager` 对 task 内部 `runtimeBindings` 增加 alias 唯一性约束
  - 同一 task 中重复 runtime binding alias 会在 coordination 前以 `C3D-COMPUTE-007 / RUNTIME_BINDING_FAILED` 失败
  - 新增 `tests/compute-manager.test.ts` 覆盖 duplicated runtime binding alias
- 当前推荐口径：
  - `E2 ComputeManager` 现在已经把 task-local 资源视图、runtime view、runtime binding naming 三层唯一性都收口了一轮
  - `resourceBindings -> runtimeBindings(resourceAlias + alias)` 这条消费链路当前已更适合继续承接 richer runtime semantics
- 当前下一次开始节点建议：
  - 继续沿 `ComputeManager` 补 texture extent / format metadata 约束，或 runtime binding kind-specific richer semantics
  - 或切到 `TSLManager / PhysicsManager / WebGPUPostFXManager` 做同类 binding/owner 冲突细化
- 本轮已验通：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 20. 2026-05-12 Compute Texture Metadata Semantics Follow-up

- 本轮已完成：
  - `storage-texture` 资源新增 `textureExtent`
  - `ComputeState`、resource binding snapshot、runtime binding snapshot 同步暴露 `textureExtent`
  - `texture-region` runtime binding 现在要求 storage-texture 同时声明：
    - `format`
    - 有效的 `textureExtent`
  - `texture-region` 新增 extent 越界校验，`origin + size` 不得超过声明的 texture extent
  - `apps/playground` 的 Phase E compute texture sample 已同步补上 `textureExtent`
  - 新增 `tests/compute-manager.test.ts` 覆盖 missing format / missing extent / extent overflow
- 当前推荐口径：
  - `E2 ComputeManager` 现在已经把 buffer-range、texture-region、resource binding、runtime binding naming 几条核心 runtime view 边界都收口了一轮
  - `texture-region` 已从“基础形状校验”推进到“依赖显式 texture metadata 的受控 runtime view”
- 当前下一次开始节点建议：
  - 继续沿 `ComputeManager` 深化 kind-specific richer semantics，例如 texture dimensionality/profile 或 buffer alignment 语义
  - 或切到 `TSLManager / PhysicsManager / WebGPUPostFXManager` 做同类 runtime binding / owner / metadata 细化
- 本轮已验通：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 21. 2026-05-12 Compute Buffer Alignment Semantics Follow-up

- 本轮已完成：
  - `storage-buffer` 资源新增可选 `bufferAlignment`
  - `ComputeState`、resource binding snapshot、runtime binding snapshot 同步暴露 `bufferAlignment`
  - 当资源声明了 `bufferAlignment` 时：
    - metadata 本身必须是有效的正整数且大于 `1`
    - `buffer-range` 的 `byteOffset / byteLength` 都必须满足该 alignment
  - `apps/playground` 的 Phase E compute buffer sample 已同步补上 `bufferAlignment`
  - 新增 `tests/compute-manager.test.ts` 覆盖 invalid alignment metadata / misaligned range
- 当前推荐口径：
  - `E2 ComputeManager` 现在已经把 `buffer-range` 与 `texture-region` 两类 runtime view 都推进到 metadata-aware 的 richer semantics
  - `buffer-range` 已从“整数 + 不越界”推进到“可选 alignment-aware 的受控 runtime view”
- 当前下一次开始节点建议：
  - 继续沿 `ComputeManager` 深化 kind-specific richer semantics，例如 texture profile / dimension 语义或 buffer usage profile
  - 或切到 `TSLManager / PhysicsManager / WebGPUPostFXManager` 做同类 runtime binding / owner / metadata 细化
- 本轮已验通：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 22. 2026-05-12 WebGPU PostFX Binding Naming Semantics Follow-up

- 本轮已完成：
  - `WebGPUPostFXManager` 对 effect 内部 `postProcessingBindings` 增加 alias 唯一性约束
  - 同一 effect 中重复 post-processing binding alias 会在 coordination 前以 `C3D-WGPU-PFX-008 / POSTPROCESSING_BINDING_FAILED` 失败
  - 新增 `tests/webgpu-postfx-manager.test.ts` 覆盖 duplicated post-processing binding alias
- 当前推荐口径：
  - `E3 WebGPUPostFXManager` 已从“post-processing binding value 校验”继续推进到“binding naming semantics”
  - `postProcessingBindings` 当前已经具备 `id + alias` 双层唯一性，更适合后续继续承接 richer coordination 语义
- 当前下一次开始节点建议：
  - 继续沿 `WebGPUPostFXManager` 深化 pipeline binding alias/metadata 语义，或 post-processing binding kind-specific metadata
  - 或切到 `TSLManager / PhysicsManager` 做同类 runtime binding / backend binding naming 细化
- 本轮已验通：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/webgpu-postfx-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 23. 2026-05-12 WebGPU PostFX Pipeline Naming Semantics Follow-up

- 本轮已完成：
  - `WebGPUPostFXManager` 对 effect 内部 `pipelineBindings` 增加 alias 唯一性约束
  - 同一 effect 中重复 pipeline binding alias 会在 acquire 前以 `C3D-WGPU-PFX-007 / EFFECT_BINDING_FAILED` 失败
  - 新增 `tests/webgpu-postfx-manager.test.ts` 覆盖 duplicated pipeline binding alias
- 当前推荐口径：
  - `E3 WebGPUPostFXManager` 现在已经把 `pipelineBindings` 与 `postProcessingBindings` 两条 naming semantics 都收口了一轮
  - effect 内部 binding surface 当前已具备更对称的 naming 约束，更适合后续继续承接 richer coordination 语义
- 当前下一次开始节点建议：
  - 继续沿 `WebGPUPostFXManager` 深化 pipeline binding metadata / stage contract，或 post-processing binding kind-specific metadata
  - 或切到 `TSLManager / PhysicsManager` 做同类 runtime binding / backend binding naming 细化
- 本轮已验通：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/webgpu-postfx-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 24. 2026-05-12 WebGPU PostFX Pipeline Stage Contract Follow-up

- 本轮已完成：
  - `WebGPUPostFXManager` 对 effect 内部 `pipelineBindings` 增加 stage contract 校验
  - 当 binding 显式声明 `stage` 且与 registered pipeline 的 `stage` 不一致时，会在 acquire 前以 `C3D-WGPU-PFX-007 / EFFECT_BINDING_FAILED` 失败
  - 当 binding 未声明 `stage` 时，resolved binding snapshot 与 pipeline lifecycle context 继续继承 registered pipeline 的 `stage`
  - 新增 `tests/webgpu-postfx-manager.test.ts` 覆盖 explicit mismatch 与 implicit stage inheritance
- 当前推荐口径：
  - `E3 WebGPUPostFXManager` 已从 binding value validation / naming semantics 继续推进到 pipeline metadata-aware stage contract
  - effect authoring surface 现在对 `pipelineId / alias / stage` 都有更明确的一致性约束，更适合后续继续承接 richer pipeline metadata
- 当前下一次开始节点建议：
  - 继续沿 `WebGPUPostFXManager` 深化 pipeline binding metadata，例如按 `kind` 匹配 capability/profile，或补 post-processing binding 的 kind-specific metadata
  - 或切到 `TSLManager / PhysicsManager` 做同类 runtime binding / metadata 收口
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/webgpu-postfx-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 25. 2026-05-12 WebGPU PostFX Binding Target Uniqueness Follow-up

- 本轮已完成：
  - `WebGPUPostFXManager` 对 effect 内部 `pipelineBindings` 增加 pipeline target 唯一性约束
  - 同一 effect 中重复绑定同一个 `pipelineId` 时，会在 acquire 前以 `C3D-WGPU-PFX-007 / EFFECT_BINDING_FAILED` 失败
  - `WebGPUPostFXManager` 对 effect 内部 `postProcessingBindings` 增加 binding kind 唯一性约束
  - 同一 effect 中重复绑定同一个 post-processing `kind` 时，会在 coordination 前以 `C3D-WGPU-PFX-008 / POSTPROCESSING_BINDING_FAILED` 失败
  - 新增 `tests/webgpu-postfx-manager.test.ts` 覆盖 duplicated pipeline target 与 duplicated post-processing kind
- 当前推荐口径：
  - `E3 WebGPUPostFXManager` 已从 naming / stage contract 继续推进到 effect-local binding target uniqueness
  - effect authoring surface 现在对“名字是否冲突”和“目标是否重复命中”都开始有显式约束，更适合继续承接 richer metadata
- 当前下一次开始节点建议：
  - 继续沿 `WebGPUPostFXManager` 深化 pipeline kind/profile metadata 契约，或补 post-processing binding 的 richer numeric/profile metadata
  - 或切到 `TSLManager / PhysicsManager` 做同类 runtime binding / metadata 收口
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/webgpu-postfx-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 26. 2026-05-12 Physics Binding Target Uniqueness Follow-up

- 本轮已完成：
  - `PhysicsManager` 对 world 内部 `backendBindings` 增加 backend target 唯一性约束
  - 同一 world 中重复绑定同一个 `backendId` 时，会在 acquire 前以 `C3D-PHYSICS-010 / WORLD_BINDING_FAILED` 失败
  - `PhysicsManager` 对 world 内部 `backendBindings` 增加 alias 唯一性约束
  - 同一 world 中重复复用同一个 backend binding `alias` 时，会在 acquire 前以 `C3D-PHYSICS-010 / WORLD_BINDING_FAILED` 失败
  - `PhysicsManager` 对 world 内部 body runtime binding 增加 resolved object target 唯一性约束
  - 同一 world 中多个 body 最终解析到同一个 scene object 时，会在 runtime coordination 前以 `C3D-PHYSICS-011 / BODY_BINDING_FAILED` 失败
  - 新增 `tests/physics-manager.test.ts` 覆盖 duplicated backend target / duplicated backend alias / duplicated body runtime target
- 当前推荐口径：
  - `E5 PhysicsManager` 已从 backend/world/body 的首轮真实绑定继续推进到 world-local binding target uniqueness
  - physics world authoring surface 现在对“引用是否存在”和“目标是否重复命中”都开始有显式约束，适合后续继续承接 richer backend metadata
- 当前下一次开始节点建议：
  - 继续沿 `PhysicsManager` 深化 backend kind/profile metadata 契约，或 body runtime metadata（例如 mass/bodyType 语义边界）
  - 或切回 `TSLManager` 做同类 runtime binding alias / target uniqueness 收口
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/physics-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 34. 2026-05-13 PhysicsProvider Step / Dispose Boundary Follow-up

- 本轮已完成：
  - 新增 provider step failure 边界测试
  - provider step 失败时，`PhysicsManager.stepWorld()` 会记录结构化 `C3D-PHYSICS-008 / WORLD_STEP_FAILED`
  - provider step 失败后 world 保持 active，backend claim 与 runtime binding 仍保留，业务侧可继续 stop 清理
  - 新增 active world dispose cleanup 测试
  - `dispose()` active world 时会调用 provider `disposeBody / destroyWorld`，并继续执行 body `decoordinate` 与 backend `release`
- 当前推荐口径：
  - `PhysicsProvider` contract scaffold 已覆盖 start / step / stop / dispose 的首轮 lifecycle，以及 provider start failure / step failure 的结构化路径
  - 下一步可开始评估真实 physics provider adapter，或先补 playground provider mode dogfood
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/physics-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 35. 2026-05-13 PhysicsProvider Playground Dogfood Follow-up

- 本轮已完成：
  - `PhysicsBackendSnapshot` 新增 `providerAttached`
  - `PhysicsManager.state.backends[]` 稳定暴露 provider 是否接入
  - `apps/playground` 的 physics dogfood backend 挂载 internal noop `PhysicsProvider`
  - playground physics label 增加 `provider:adapter / provider:none`
- 当前推荐口径：
  - 阶段 F 的 F1 已从 manager-only provider contract scaffold 推进到消费层可观测 provider mode
  - 当前 noop provider 是 dogfood/smoke adapter，不是最终真实物理引擎接入
- 当前下一次开始节点建议：
  - 优先评估并落地首个真实 physics provider adapter，推荐 Rapier
  - 若暂不引入外部依赖，可继续补 provider-specific report / artifact catalog 字段
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/physics-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 36. 2026-05-13 Physics Body Shape Contract Follow-up

- 本轮已完成：
  - `PhysicsBodyDefinition` 新增可选 `shape`
  - `PhysicsBodySnapshot`、`PhysicsBodyRuntimeBindingSnapshot`、`PhysicsBodyRuntimeBindingContext` 同步暴露 shape
  - 首轮支持 `box / sphere / capsule`
  - `PhysicsManager` 对 shape metadata 增加有限正数校验
  - playground physics dogfood body 已声明 `box` shape
- 当前推荐口径：
  - F1 已开始沉淀真实 physics adapter 所需的 collider contract
  - provider 仍只消费稳定 metadata，不暴露底层 collider/runtime 实例
- 当前下一次开始节点建议：
  - 若继续不引入外部依赖，可补 gravity / integration / write-back contract 设计
  - 若允许新增依赖，可开始接 Rapier adapter，将当前 `shape` 映射到 collider descriptor
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/physics-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 37. 2026-05-13 Physics Provider Step Write-back Follow-up

- 本轮已完成：
  - `PhysicsProvider.step()` 支持可选返回 `PhysicsProviderStepResult`
  - `PhysicsProviderStepResult.bodyTransforms[]` 可以表达 provider 模拟后的 body transform
  - `PhysicsManager.stepWorld()` 会校验 provider transform update，并由 manager 写回 scene object
  - 写回后会再次刷新 runtime snapshot，再调用 world `step()`
  - 新增测试覆盖 provider step transform write-back 与非法 provider transform update
- 当前推荐口径：
  - F1 已形成 provider 最小闭环：read scene object -> provider step -> manager write-back -> refreshed snapshot
  - provider 仍不直接暴露底层 rigid body / collider / scene object 实例
- 当前下一次开始节点建议：
  - 若继续 contract 层，可补 world gravity / integration metadata
  - 若进入真实 adapter，可将当前 `shape + bodyTransforms` contract 映射到 Rapier
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/physics-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 38. 2026-05-13 Physics World Simulation Contract Follow-up

- 本轮已完成：
  - `PhysicsWorldDefinition` 新增可选 `simulation`
  - simulation 支持 `gravity / fixedTimeStepSeconds / maxSubSteps`
  - world snapshot、world lifecycle context、provider context 均暴露 normalized simulation
  - `PhysicsManager` 增加 simulation metadata 校验
  - playground physics dogfood world 已声明默认 simulation policy
- 当前推荐口径：
  - F1 provider contract 已具备 world-level simulation policy、body shape、step write-back 三个真实 adapter 必需面
  - manager 继续持有语义 ownership，provider 只消费稳定 context
- 当前下一次开始节点建议：
  - 若继续 contract 层，可补 sleep/activation 或 collision filtering metadata
  - 若进入真实 adapter，可开始接 Rapier，把 simulation + shape + bodyTransforms 串成最小 provider
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/physics-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 39. 2026-05-13 Rapier Physics Provider Alpha Follow-up

- 本轮已完成：
  - `@cerebro3d/core` 新增 `@dimforge/rapier3d-compat`
  - 新增 `createRapierPhysicsProvider()`
  - Rapier provider 映射 world simulation、body type、body shape
  - Rapier provider step 后返回 `bodyTransforms`，由 `PhysicsManager` 写回 scene object
  - playground physics dogfood backend 已切到 Rapier provider
  - 新增 Rapier provider smoke test
- 当前推荐口径：
  - F1 已从 contract alpha 推进到真实 provider alpha
  - 当前 Rapier path 是最小闭环，不是完整物理引擎能力封装
- 当前下一次开始节点建议：
  - 补 friction/restitution/collision groups 这类 collider material/filtering metadata
  - 或补 Rapier provider fallback/degraded 文档和 playground report 标记
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/physics-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 40. 2026-05-13 Physics Collider Material Contract Follow-up

- 本轮已完成：
  - `PhysicsBodyDefinition` 新增可选 `material`
  - material 支持 `friction / restitution / density`
  - body snapshot、runtime binding snapshot、coordinate context 均暴露 normalized material
  - `PhysicsManager` 增加 material metadata 校验
  - Rapier provider 映射 `setFriction / setRestitution / setDensity`
  - playground physics dogfood body 已声明 material
- 当前推荐口径：
  - F1 Rapier alpha 已覆盖 simulation、shape、material、step write-back
  - 仍未覆盖 collision filtering、contact events、sleep/activation、debug draw
- 当前下一次开始节点建议：
  - 优先补 collision groups/filtering contract
  - 或补 contact event diagnostics/report 路径
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/physics-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 41. 2026-05-13 Physics Collision Filter Contract Follow-up

- 本轮已完成：
  - `PhysicsBodyDefinition` 新增可选 `filter`
  - filter 支持 `collisionMemberships / collisionFilters / solverMemberships / solverFilters`
  - group id 校验为唯一 `0..15` 整数，且提供时数组不能为空
  - body snapshot、runtime binding snapshot、coordinate context 均暴露 normalized filter
  - `PhysicsManager` 增加 filter metadata 校验
  - Rapier provider 映射 `setCollisionGroups / setSolverGroups`
  - playground physics dogfood body 已声明 collision / solver group 0
- 当前推荐口径：
  - F1 Rapier alpha 已覆盖 simulation、shape、material、collision filtering、step write-back
  - provider 仍不暴露 Rapier `World / RigidBody / Collider` 给业务侧
  - playground build 仍会出现 Rapier compat inline WASM 相关 chunk size warning，这是当前已知体积边界
- 当前下一次开始节点建议：
  - 优先补 contact event diagnostics/report 路径
  - 或补 sleep/activation / debug draw 这类 provider runtime observability
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/physics-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 42. 2026-05-13 Compute Provider Contract Scaffold Follow-up

- 本轮已完成：
  - `ComputeTaskDefinition` 新增可选 `provider`
  - 新增 `ComputeProvider` contract
  - provider 支持 `createResource / destroyResource / createRuntimeView / disposeRuntimeView / dispatchTask`
  - 新增 provider context 类型：resource、runtime view、dispatch
  - `ComputeManager.runTask()` 在 resource acquire 与 runtime coordinate 后创建 provider runtime
  - provider dispatch 后仍调用业务侧 task `run`
  - task 完成后倒序释放 provider runtime，再 decoordinate / release resource claims
  - provider runtime creation 失败时会释放已创建 view/resource，并继续回滚 coordination 与 resource claim
  - 新增 `tests/compute-manager.test.ts` 覆盖 provider lifecycle happy path 与 runtime view creation rollback
- 当前推荐口径：
  - F2 已从“未开始”推进到 provider contract scaffold
  - provider 仍只消费稳定 snapshot/context，不暴露 WebGPU 原生对象给业务侧
  - 当前还没有真实 WebGPU compute adapter
- 当前下一次开始节点建议：
  - 继续补 provider dispatch failure cleanup / diagnostics 细边界
  - 或开始新增 `BasicComputeProvider` / `WebGPUComputeProvider` 的最小 adapter 原型
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`

## 43. 2026-05-13 Compute Provider Diagnostics / Dispatch Failure Follow-up

- 本轮已完成：
  - `ComputeTaskSnapshot` 新增 `providerAttached`
  - task state 现在可以稳定显示是否挂载 compute provider adapter
  - provider `dispatchTask` 失败时会清理已创建 runtime view / resource
  - dispatch failure 后不会继续调用业务侧 task `run`
  - dispatch failure 后仍会执行 runtime decoordinate 与 resource release
  - 新增 `tests/compute-manager.test.ts` 覆盖 dispatch failure cleanup
- 当前推荐口径：
  - F2 provider scaffold 已覆盖 happy path、runtime view creation rollback、dispatch failure cleanup
  - provider 仍只消费 stable snapshots，不暴露 WebGPU 原生对象
- 当前下一次开始节点建议：
  - 开始新增最小 `BasicComputeProvider` 或 `WebGPUComputeProvider` 原型
  - 或继续细化 provider cleanup failure diagnostics
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`

## 44. 2026-05-13 Basic Compute Provider Dogfood Follow-up

- 本轮已完成：
  - 新增 `createBasicComputeProvider()`
  - 新增 `BasicComputeProviderOptions`
  - basic provider 记录 resource / runtime view lifecycle，并支持可选 `dispatch` hook
  - `@cerebro3d/core` 导出 basic compute provider
  - playground compute dogfood task 已挂载 basic compute provider
  - 新增测试覆盖 compute task 通过 basic provider dispatch
- 当前推荐口径：
  - F2 已从 contract scaffold 推进到第一个可 dogfood provider adapter
  - basic provider 不是 WebGPU 实现，只用于稳定验证 provider lifecycle
  - provider 仍不暴露 WebGPU 原生对象
- 当前下一次开始节点建议：
  - 开始真实 `WebGPUComputeProvider` 原型
  - 先映射 storage-buffer / storage-texture descriptor，再映射 runtime view / dispatch
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 45. 2026-05-13 WebGPU Compute Provider Prototype Follow-up

- 本轮已完成：
  - 新增 `createWebGPUComputeProvider()`
  - 新增 WebGPU compute provider options / runtime handle 类型
  - provider 通过 options 注入 device，不从业务 facade 暴露原生 WebGPU 对象
  - `storage-buffer` 已映射到 `device.createBuffer({ label, size, usage })`
  - `storage-texture` 已映射到 `device.createTexture({ label, size, format, usage })`
  - runtime view 会关联到 provider 内部 resource handle
  - `dispatchTask` 会调用可选 `dispatch(context, runtime)` hook
  - task cleanup 会调用 buffer / texture `destroy()`
  - 新增测试覆盖 resource descriptor、runtime view handle、dispatch runtime 与 destroy cleanup
- 当前推荐口径：
  - F2 已从 basic dogfood provider 推进到 device-injected WebGPU provider prototype
  - 当前还不是完整 compute pipeline implementation
  - manager 与业务 facade 仍只消费 stable snapshot/context
- 当前下一次开始节点建议：
  - 补 shader / pipeline / workgroup dispatch contract
  - 或把 renderer WebGPU device 获取口做成受控内部 provider wiring
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 46. 2026-05-13 Compute Dispatch / Pipeline Contract Follow-up

- 本轮已完成：
  - `ComputeTaskDefinition` 新增可选 `dispatch`
  - dispatch 支持 `shaderCode / entryPoint / workgroups / label`
  - `ComputeTaskSnapshot`、task run context、provider dispatch context 均暴露 normalized dispatch snapshot
  - `ComputeManager` 增加 dispatch metadata 校验
  - 非空 shaderCode、非空 entryPoint、三元正整数 workgroups 已有结构化错误路径
  - `createWebGPUComputeProvider()` 支持 `createShaderModule / createComputePipeline`
  - provider dispatch runtime context 现在带 `dispatch / shaderModule / pipeline`
  - 新增测试覆盖 shader module / compute pipeline 创建与 invalid dispatch metadata
- 当前推荐口径：
  - F2 已覆盖 resource descriptor、runtime view、shader module、compute pipeline 的最小 provider prototype
  - 仍未自动生成 bind group / command encoder / dispatchWorkgroups
  - workgroups 已进入稳定 contract，下一步可以把它接入具体 dispatch command path
- 当前下一次开始节点建议：
  - 补 bind group / bind group layout contract
  - 或给 WebGPU provider 增加可选 command encoder / pass encoder adapter
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 47. 2026-05-13 Compute Bind Group Contract Follow-up

- 本轮已完成：
  - `ComputeTaskDispatchDefinition.bindings` 新增 bind group metadata
  - dispatch binding 支持 `runtimeBindingId / binding / visibility`
  - manager 校验 runtime binding 引用、binding slot 唯一性、runtime binding 引用唯一性、visibility 有效性
  - `ComputeTaskDispatchSnapshot.bindings` 暴露 normalized layout
  - WebGPU provider 支持 `createBindGroupLayout / createBindGroup`
  - buffer runtime view 映射到 bind group layout buffer entry 与 `{ buffer, offset, size }`
  - texture runtime view 映射到 storageTexture layout entry 与 texture handle entry
  - provider dispatch runtime 新增 `bindGroupLayout / bindGroup`
  - 新增测试覆盖 bind group descriptor 与 unknown runtime view binding
- 当前推荐口径：
  - F2 已覆盖 resource、runtime view、shader module、pipeline、bind group layout、bind group 的最小 provider prototype
  - texture region 已优先转换为 texture view，缺少 `createView` 的测试桩或自定义 handle 仍可回退
  - command encoder/pass encoder 还没自动化
  - bind group 已可交给外部 dispatch hook 使用
- 当前下一次开始节点建议：
  - 补 command encoder / compute pass / dispatchWorkgroups adapter
  - 或继续细化独立 view dimension / mip authoring contract
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 48. 2026-05-13 Compute Command Encoder Dispatch Follow-up

- 本轮已完成：
  - `createWebGPUComputeProvider()` 新增可选 `autoDispatch`
  - WebGPU provider device contract 新增 `createCommandEncoder` 与 `queue.submit`
  - 新增 command encoder / pass encoder / queue / command buffer 类型
  - `autoDispatch: true` 时 provider 会执行 `setPipeline / setBindGroup / dispatchWorkgroups / submit`
  - provider dispatch runtime context 新增 `commandEncoder / computePass / commandBuffer`
  - 外部 dispatch hook 仍会被调用，并可观察 auto-dispatch 生成的 command runtime
  - 新增测试覆盖 auto-dispatch command path
  - `WebGPUComputeTexture` 新增可选 `createView(descriptor)`，texture-region bind group entry 优先使用 texture view
  - 新增 `WebGPUComputeTextureViewDescriptor / WebGPUComputeTextureView` 类型并导出
  - `ComputeTaskDispatchBindingDefinition` 新增可选 `group`，默认 `0`
  - WebGPU provider 会按 group 创建多个 bind group layout / bind group
  - provider dispatch runtime context 新增 `bindGroups`
  - `autoDispatch: true` 会按 group 调用 `setBindGroup(group, bindGroup)`
  - WebGPU provider device contract 新增可选 `createPipelineLayout`
  - 新增 `WebGPUComputePipelineLayoutDescriptor / WebGPUComputePipelineLayout` 类型并导出
  - provider 会在可用时把 bind group layouts 组装成 pipeline layout，并写入 `createComputePipeline` descriptor
  - provider dispatch runtime context 新增 `pipelineLayout`
  - WebGPU provider options 新增 `awaitSubmittedWorkDone`
  - `WebGPUComputeQueue` 新增可选 `onSubmittedWorkDone`
  - auto dispatch 后会保存 `submittedWorkDone` promise，开启 `awaitSubmittedWorkDone` 时会等待 queue completion 后再继续 hook / task run
- 当前推荐口径：
  - F2 已覆盖到从 stable task metadata 到 WebGPU command submission 的最小 adapter path
  - texture view descriptor 现在可由 runtime binding 派生，缺少 `createView` 时仍保留兼容回退
  - dispatch binding 已支持多 bind group，`bindGroupLayout / bindGroup` 保留 group 0 兼容入口
  - pipeline layout 已进入 provider adapter path，未提供 `createPipelineLayout` 时仍兼容旧 mock/adapter
  - queue completion wait 已可选接入，默认不改变 fire-and-observe 行为
  - command path 仍由 provider options 控制，不暴露给业务 facade
- 当前下一次开始节点建议：
  - 继续细化独立 texture view dimension / mip authoring contract
  - 或补 WebGPU error scope / multi-pass / command reuse
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 49. 2026-05-13 TSL Provider Contract Scaffold Follow-up

- 本轮已完成：
  - `TSLGraphDefinition` 新增可选 `provider`
  - `TSLGraphSnapshot` 新增 `providerAttached`
  - 新增 `TSLProvider` contract：`compileGraph / createMaterialOverride / applyGraphToObject / disposeGraph`
  - 新增 provider context 类型：`TSLProviderGraphContext / TSLProviderMaterialOverrideContext / TSLProviderApplyContext / TSLProviderDisposeContext`
  - `TSLManager.activateGraph()` 接入 provider compile / material override / apply lifecycle
  - `deactivateGraph()` 与 active graph `dispose()` 会调用 provider `disposeGraph`
  - activation 失败时会尝试 provider `disposeGraph`，并继续执行既有 material/runtime rollback
  - 新增测试覆盖 provider lifecycle success 与 provider apply failure rollback
  - 新增 `createBasicTSLProvider()` dogfood adapter
  - Basic provider 保存 active graph runtime snapshot，并通过 `getSnapshot()` 暴露 cloned material/runtime binding 状态
  - Basic provider 支持透传 compile / override / apply / dispose hooks
  - `TSL_ERROR_CODES` 新增 `PROVIDER_CLEANUP_FAILED / C3D-TSL-007`
  - provider `disposeGraph` 失败现在作为 cleanup fallback 记录，不覆盖 activation 原始错误
  - deactivate / dispose active graph 时 provider cleanup 失败不会阻断 manager 清理 material/runtime/owner 状态
- 当前推荐口径：
  - F3 已完成首轮 provider 插槽、manager lifecycle 桥接与 Basic provider dogfood adapter
  - F3 cleanup diagnostics 已覆盖 provider dispose failure fallback
  - 真实 Three.js TSL / node material adapter 还未开始
  - provider context 继续保持 snapshot-only，不暴露底层 material/node 实例
- 当前下一次开始节点建议：
  - 开始实现真实 Three.js TSL / node material adapter
  - 或先把 BasicTSLProvider 接入 playground dogfood 观察面
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/tsl-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 27. 2026-05-12 TSL Binding Target Uniqueness Follow-up

- 本轮已完成：
  - `TSLManager` 对 graph 内部 `materialBindings` 增加 resolved object target 唯一性约束
  - 同一 graph 中多个 material binding 最终命中同一个 object 时，会在 resolution 阶段以 `C3D-TSL-003 / GRAPH_BINDING_FAILED` 失败
  - `TSLManager` 对 graph 内部 `runtimeBindings` 增加 runtime binding `id` 唯一性约束
  - `TSLManager` 对 graph 内部 `runtimeBindings` 增加 runtime binding `alias` 唯一性约束
  - `TSLManager` 对 graph 内部 `runtimeBindings` 增加 resolved object target 唯一性约束
  - duplicated runtime id / alias / target 会在 resolution 阶段以 `C3D-TSL-004 / RUNTIME_BINDING_FAILED` 失败
  - 新增 `tests/tsl-manager.test.ts` 覆盖 duplicated material target / duplicated runtime id / duplicated runtime alias / duplicated runtime target
- 当前推荐口径：
  - `E1 TSLManager` 已从 object/material/runtime 的首轮真实绑定继续推进到 graph-local binding target uniqueness
  - TSL graph authoring surface 现在对“目标能否解析”“目标是否被他图占用”“图内是否重复命中”都有显式约束，适合后续继续承接 richer runtime metadata
- 当前下一次开始节点建议：
  - 继续沿 `TSLManager` 深化 material/runtime metadata 语义，例如 graph-local profile / override contract
  - 或回到 `PhysicsManager / WebGPUPostFXManager` 做 kind/profile 元数据细化
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/tsl-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 30. 2026-05-13 TSL Material Color Format Follow-up

- 本轮已完成：
  - `TSLManager` 对 material binding 的字符串 `color` override 增加 hex format contract
  - 字符串颜色现在会先 trim，再要求满足 `#rgb` 或 `#rrggbb`
  - 非 hex 字符串会在 material binding apply 阶段以 `C3D-TSL-005 / GRAPH_BINDING_FAILED` 失败
  - 数字颜色路径继续保留有限数约束
  - 新增 `tests/tsl-manager.test.ts` 覆盖 trimmed hex color 与 invalid string color format
- 当前推荐口径：
  - `E1 TSLManager` 已从 material override metadata-aware runtime semantics 继续推进到 color format-aware contract
  - TSL material authoring surface 现在不再把任意字符串交给底层材质层解析，更适合后续承接 profile / override 语义
- 当前下一次开始节点建议：
  - 继续沿 `TSLManager` 深化 material/runtime override contract，例如 runtime binding metadata 或更正式的 color profile
  - 或切回 `PhysicsManager / WebGPUPostFXManager` 做 kind/profile metadata 细化
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/tsl-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 50. 2026-05-14 WebGPU PostFX Provider Scaffold Follow-up

- 本轮已完成：
  - `WebGPUPostFXEffectDefinition` 新增可选 `provider`
  - `WebGPUPostFXEffectSnapshot` 新增 `providerAttached`
  - 新增 `WebGPUPostFXProvider` contract：`createPipeline / acquirePipeline / applyEffect / releasePipeline / disposePipeline`
  - 新增 `WebGPUPostFXProviderPipelineContext / WebGPUPostFXProviderEffectContext`
  - `WebGPUPostFXManager.enableEffect()` 接入 provider pipeline create/acquire、effect apply 与失败回滚
  - `disableEffect()` / active `dispose()` 接入 provider release/dispose cleanup fallback
  - `WEBGPU_POSTFX_ERROR_CODES.PROVIDER_CLEANUP_FAILED / C3D-WGPU-PFX-010` 用于记录 provider cleanup failure
  - 新增 `createBasicWebGPUPostFXProvider()` dogfood adapter 与 snapshot 观察面
  - 新增测试覆盖 provider lifecycle success、provider apply failure rollback、provider cleanup failure 不覆盖原始 enable error
- 当前推荐口径：
  - F4 已完成首轮 provider 插槽、manager lifecycle 桥接与 Basic provider dogfood adapter
  - 真实 WebGPU render graph / pass / renderer adapter 还未开始
  - provider context 继续保持 snapshot-only，不暴露 command encoder、pass instance 或 renderer internals
- 当前下一次开始节点建议：
  - 开始设计真实 WebGPU PostFX provider 的 pipeline/pass descriptor
  - 或先把 BasicWebGPUPostFXProvider 接入 playground dogfood provider mode 展示
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/webgpu-postfx-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 51. 2026-05-14 WebGPU PostFX Provider Dogfood Follow-up

- 本轮已完成：
  - playground Phase E/F WebGPU PostFX sample effect 挂载 `createBasicWebGPUPostFXProvider()`
  - `formatPhaseEDogfoodPostFXLabel()` 增加 `provider:adapter / provider:none`
  - dogfood report 可通过 WebGPU PostFX runtime label 消费 provider mode
- 当前推荐口径：
  - F4 已从 core scaffold 推进到 playground dogfood 消费层
  - Basic provider 仍是 snapshot-aware adapter，不代表真实 WebGPU render graph/pass 已完成
- 当前下一次开始节点建议：
  - 设计 `WebGPUPostFXPipelineDefinition` 的真实 provider-side descriptor metadata
  - 或进入 F5 XR Runtime Provider scaffold
- 本轮建议验证：
  - `pnpm --filter playground run build`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`

## 52. 2026-05-14 WebGPU PostFX Provider Descriptor Follow-up

- 本轮已完成：
  - `WebGPUPostFXPipelineDefinition.providerDescriptor`
  - `WebGPUPostFXPipelineProviderDescriptorDefinition`
  - `WebGPUPostFXPipelineProviderDescriptorSnapshot`
  - `WebGPUPostFXPipelineBlendMode`
  - pipeline state snapshot 与 effect pipeline binding snapshot 暴露 normalized descriptor
  - provider pipeline context 可消费 `pipeline.providerDescriptor`
  - Basic provider clone descriptor，避免共享 `workgroups` 数组引用
  - playground PostFX dogfood pipeline 声明最小 render pass descriptor
- 当前推荐口径：
  - F4 已从 provider lifecycle scaffold 继续推进到 provider-side pipeline/pass descriptor contract
  - 真实 WebGPU pass/render graph adapter 仍未开始
- 当前下一次开始节点建议：
  - 继续补 provider descriptor validation / failure diagnostics
  - 或设计真实 WebGPU render pass adapter prototype
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/webgpu-postfx-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 53. 2026-05-14 WebGPU PostFX Descriptor Validation Follow-up

- 本轮已完成：
  - `WEBGPU_POSTFX_ERROR_CODES.PIPELINE_DESCRIPTOR_FAILED / C3D-WGPU-PFX-011`
  - `WebGPUPostFXManager.enableEffect()` 在 pipeline acquire 前校验 provider descriptor
  - 校验 invalid `blendMode`
  - 校验 `workgroups` 为三元正整数
  - 阻止 render pipeline 声明 compute `workgroups`
  - 阻止 `entryPoint` 在缺少 `shaderCode` 时单独声明
  - compute pipeline 声明 `shaderCode` 时要求 `entryPoint / workgroups`
  - 新增测试覆盖 descriptor validation failure 不触发 pipeline acquire
- 当前推荐口径：
  - F4 provider descriptor 已从 snapshot metadata 进入 manager-level validation
  - 真实 WebGPU pass/render graph adapter 仍未开始
- 当前下一次开始节点建议：
  - 开始实现最小 `createWebGPUPostFXProvider()` prototype
  - 或切到 F5 XR Runtime Provider scaffold
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/webgpu-postfx-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 54. 2026-05-14 WebGPU PostFX Provider Prototype Follow-up

- 本轮已完成：
  - 新增 `createWebGPUPostFXProvider()`
  - 新增 WebGPU PostFX provider device / descriptor / runtime handle 类型
  - provider 通过 options 注入 device，不从业务 facade 暴露原生 WebGPU 对象
  - shader-backed descriptor 支持 `createShaderModule`
  - compute pipeline descriptor 支持 `createComputePipeline`
  - render pipeline descriptor 支持 `createRenderPipeline`
  - render color target format、blend mode、depth format 已映射到 provider descriptor
  - provider lifecycle hooks 可以观察 pipeline runtime
  - 新增测试覆盖 render pipeline runtime 与 compute pipeline runtime
- 当前推荐口径：
  - F4 已从 Basic provider / descriptor contract 推进到 WebGPU provider prototype
  - 还未自动创建 render pass、command encoder 或 render graph node
- 当前下一次开始节点建议：
  - 继续补 render pass / command encoder adapter
  - 或切到 F5 XR Runtime Provider scaffold
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/webgpu-postfx-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 55. 2026-05-14 WebGPU PostFX Command Path Follow-up

- 本轮已完成：
  - `createWebGPUPostFXProvider()` 新增 `autoDispatch / autoRender`
  - 新增 `awaitSubmittedWorkDone`
  - 新增 `renderPassDescriptor(context, runtime)`
  - 新增 `renderVertexCount / renderInstanceCount`
  - provider device contract 新增 `createCommandEncoder / queue.submit / queue.onSubmittedWorkDone`
  - compute pipeline 可自动执行 command encoder + compute pass + dispatchWorkgroups + submit
  - render pipeline 可自动执行 command encoder + render pass + draw + submit
  - provider runtime 新增 command encoder / pass / command buffer / queue completion handles
  - 新增测试覆盖 auto compute dispatch 与 auto render pass command path
- 当前推荐口径：
  - F4 WebGPU PostFX provider prototype 已覆盖 shader module、pipeline creation 与 opt-in command submission
  - render pass attachment 仍由 provider options 注入，不进入业务 facade
  - 还未实现 render graph node reuse、multi-pass 编排或 WebGPU error scope
- 当前下一次开始节点建议：
  - 若继续 F4：补 queue completion/error scope diagnostics 或 multi-pass descriptor
  - 或切到 F5 XR Runtime Provider scaffold
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/webgpu-postfx-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 56. 2026-05-14 WebGPU PostFX GPU Error Scope Follow-up

- 本轮已完成：
  - `createWebGPUPostFXProvider()` 新增 `errorScope / awaitErrorScope`
  - provider device contract 新增 `pushErrorScope / popErrorScope`
  - provider runtime 新增 `gpuErrorScope / gpuError`
  - command submission 可选 push/pop GPU error scope
  - 非阻塞 error scope promise 可由 provider hook 观察
  - `awaitErrorScope: true` 时 GPU error 会触发 provider failure，并通过 `WebGPUPostFXManager` 既有 `EFFECT_ENABLE_FAILED` rollback
  - 新增测试覆盖非阻塞 error scope observation 与 awaited error rollback
- 当前推荐口径：
  - F4 WebGPU PostFX provider prototype 已覆盖 pipeline creation、command submission、queue completion 与 GPU error scope
  - 还未实现 render graph node reuse / multi-pass 编排
- 当前下一次开始节点建议：
  - F4 可视为 alpha 级 provider path，下一步可以提交一版
  - 或开始 F5 XR Runtime Provider scaffold
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/webgpu-postfx-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 57. 2026-05-14 XR Runtime Provider Scaffold Follow-up

- 本轮已完成：
  - `XRSessionDefinition.provider`
  - `XRSessionSnapshot.providerAttached`
  - `XRRuntimeProvider` contract：`requestSession / resolveReferenceSpace / resolveInputSource / createHitTestSource / disposeRuntimeBinding / endSession`
  - `XRProviderSessionContext / XRProviderRuntimeBindingContext`
  - `XRManager.startSession()` 接入 provider request/resolve lifecycle
  - `stopSession()` 与 active `dispose()` 接入 provider cleanup fallback
  - start 失败时回滚 provider runtime、runtime coordination 与 capability claim
  - `XR_ERROR_CODES.PROVIDER_CLEANUP_FAILED / C3D-XR-011`
  - 新增测试覆盖 provider lifecycle success 与 provider runtime resolution failure rollback
- 当前推荐口径：
  - F5 已完成首轮 provider scaffold
  - 真实浏览器 WebXR adapter 尚未开始
  - provider context 仍保持 snapshot-only，不暴露 `XRSession / XRReferenceSpace / XRHitTestSource`
- 当前下一次开始节点建议：
  - 新增 BasicXRRuntimeProvider dogfood adapter
  - 或开始真实 WebXR provider prototype
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/xr-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 58. 2026-05-14 Basic XR Runtime Provider Dogfood Follow-up

- 本轮已完成：
  - 新增 `createBasicXRRuntimeProvider()`
  - 新增 Basic XR provider snapshot / options 类型
  - Basic provider 保存 active session runtime snapshot
  - 支持 request/resolve/create/dispose/end hooks
  - playground XR dogfood session 挂载 Basic XR runtime provider
  - `formatPhaseEDogfoodXRLabel()` 增加 `provider:adapter / provider:none`
  - 新增测试覆盖 Basic provider snapshot lifecycle
- 当前推荐口径：
  - F5 已从 manager scaffold 推进到 playground dogfood 消费层
  - 真实浏览器 WebXR adapter 仍未开始
- 当前下一次开始节点建议：
  - 开始真实 WebXR provider prototype
  - 或提交一版 F4/F5 provider scaffold 代码
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/xr-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 31. 2026-05-13 Phase E Metadata Contract Closure Follow-up

- 本轮已完成：
  - `ComputeManager` 对 `storage-texture` 的 `format` metadata 增加受控 profile 校验
  - 非支持的 storage texture format 会在 `texture-region` runtime binding resolution 阶段以 `C3D-COMPUTE-007 / RUNTIME_BINDING_FAILED` 失败
  - `PhysicsManager` 对 body runtime transform 增加有限数与正 scale 校验
  - 非有限 position/rotation/scale 或非正 scale 会在 world start / step 的 body runtime binding resolution 阶段以 `C3D-PHYSICS-011 / BODY_BINDING_FAILED` 失败
  - `WebGPUPostFXManager` 对 pipeline `kind/stage` 增加兼容契约：`compute` 仅允许 `setup/main`，`render` 仅允许 `main/composite`
  - incompatible pipeline kind/stage 会在 effect enable 的 pipeline binding resolution 阶段以 `C3D-WGPU-PFX-007 / EFFECT_BINDING_FAILED` 失败
  - 新增 `tests/compute-manager.test.ts`、`tests/physics-manager.test.ts`、`tests/webgpu-postfx-manager.test.ts` 覆盖上述 contract
- 当前推荐口径：
  - 阶段 E 的五条高级能力线均已完成稳定入口、首轮真实受控绑定、首轮 runtime coordination，并继续补齐一轮 metadata/profile contract
  - 这已经覆盖阶段 E 原定的“高级能力稳定入口 + backend 门槛 + diagnostics + 测试契约 + playground dogfood”收口口径
  - 更深的真实 GPU compute、完整 TSL node graph、真实物理引擎适配和完整 WebXR runtime 深挖，应作为后续阶段的真实后端实现工作，而不再阻塞阶段 E 的架构收口
- 当前下一次开始节点建议：
  - 若要进入后续阶段，优先从真实 backend/provider 接入设计开始，而不是继续在阶段 E 内无限补 metadata
  - 若继续做阶段 E 质量扫尾，可补正式 examples / demo docs / 自动化 dogfood 回归
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts tests/physics-manager.test.ts tests/webgpu-postfx-manager.test.ts tests/tsl-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`

## 32. 2026-05-13 Phase F Kickoff Follow-up

- 本轮已完成：
  - 新增 `docs/zh/cerebro3d-phase-f-checklist.md`
  - 正式把阶段 F 定义为“真实 Provider 接入阶段”
  - 明确阶段 E 已收口，真实 GPU compute、TSL node graph、physics engine adapter、WebGPU post-FX provider、WebXR runtime 深挖进入阶段 F
  - 阶段 F 推荐顺序更新为：
    1. `PhysicsProvider`
    2. `ComputeProvider`
    3. `TSLProvider`
    4. `WebGPUPostFXProvider`
    5. `XRRuntimeProvider`
    6. `Examples / Automation`
  - 中文文档导航已加入阶段 F checklist
- 当前推荐口径：
  - `E`：收口
  - `F`：启动
  - 下一个代码切入点建议为 `PhysicsProvider` contract scaffold
- 当前下一次开始节点建议：
  - 新增 physics provider 类型定义
  - 让 `PhysicsBackendDefinition` 可选挂载 provider
  - 在 `PhysicsManager.startWorld / stepWorld / stopWorld / dispose` 中接入 provider lifecycle
  - 先用 test provider 验证 success / failure rollback，再决定是否接真实第三方物理库

## 33. 2026-05-13 PhysicsProvider Contract Scaffold Follow-up

- 本轮已完成：
  - 新增 `PhysicsProvider` contract
  - 新增 provider world / body / step context 类型
  - `PhysicsBackendDefinition` 支持可选 `provider`
  - `PhysicsManager.startWorld()` 接入 provider world/body 创建与 body sync
  - `PhysicsManager.stepWorld()` 接入 provider body sync 与 provider step
  - `PhysicsManager.stopWorld()` / `dispose()` 接入 provider body/world 释放
  - provider body creation 失败时会回滚 provider runtime、body coordination 与 backend claim
  - 新增 `tests/physics-manager.test.ts` 覆盖 provider lifecycle success 与 provider body creation rollback
- 当前推荐口径：
  - 阶段 F 已完成第一笔 contract scaffold
  - `PhysicsProvider` 现在已有可测试的 provider adapter 插槽，但还未接入具体第三方物理库
- 当前下一次开始节点建议：
  - 继续补 provider step failure / dispose cleanup 更细边界
  - 或开始评估真实 physics provider adapter：优先 Rapier，其次 Cannon / Ammo
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/physics-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 28. 2026-05-12 Physics Body Mass Metadata Follow-up

- 本轮已完成：
  - `PhysicsManager` 对 body runtime binding 增加 `mass` metadata 有效性约束
  - 当 body 声明 `mass` 时，必须是有限且不小于 `0` 的数值；否则会在 resolution 阶段以 `C3D-PHYSICS-011 / BODY_BINDING_FAILED` 失败
  - `dynamic` body 现在要求显式声明一个大于 `0` 的 `mass`
  - `static / kinematic` body 不允许声明正质量
  - 新增 `tests/physics-manager.test.ts` 覆盖 missing dynamic mass / invalid non-dynamic positive mass / invalid non-finite mass
- 当前推荐口径：
  - `E5 PhysicsManager` 已从 world-local binding target uniqueness 继续推进到 body metadata-aware runtime semantics
  - physics world authoring surface 现在对“目标是否可解析”“目标是否重复命中”“bodyType 与 mass 是否匹配”都开始有显式约束，更适合后续接 richer backend metadata
- 当前下一次开始节点建议：
  - 继续沿 `PhysicsManager` 深化 backend kind/profile metadata 契约，或补 body runtime metadata（例如 transform/profile 边界）
  - 或回到 `WebGPUPostFXManager / TSLManager` 做 kind/profile / override metadata 细化
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/physics-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 29. 2026-05-12 TSL Material Override Metadata Follow-up

- 本轮已完成：
  - `TSLManager` 对 material binding 增加 `color` override 的最小 metadata 有效性约束
  - 当 `color` 为字符串时，不能为空白串；当 `color` 为数字时，必须是有限数；否则会在 apply 阶段以 `C3D-TSL-005 / GRAPH_BINDING_FAILED` 失败
  - `TSLManager` 对 material binding 增加 `wireframe` override 的布尔约束
  - 非布尔 `wireframe` 会在 apply 阶段以 `C3D-TSL-005 / GRAPH_BINDING_FAILED` 失败
  - 新增 `tests/tsl-manager.test.ts` 覆盖 empty color / invalid numeric color / invalid wireframe metadata
- 当前推荐口径：
  - `E1 TSLManager` 已从 graph-local binding target uniqueness 继续推进到 material override metadata-aware runtime semantics
  - TSL graph authoring surface 现在对“target 是否可解析”“target 是否重复命中”“override metadata 是否满足最小语义”都开始有显式约束，更适合后续继续承接 richer override/profile contract
- 当前下一次开始节点建议：
  - 继续沿 `TSLManager` 深化 material/runtime override contract，例如 color format/profile 边界或 richer runtime binding metadata
  - 或切回 `PhysicsManager / WebGPUPostFXManager` 做 kind/profile metadata 细化
- 本轮建议验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/tsl-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`

## 59. 2026-05-14 WebXR Runtime Provider Prototype Follow-up

- 本轮已完成：
  - 新增 `createWebXRRuntimeProvider()`
  - 新增 WebXR runtime / session / reference space / input source / hit-test source adapter 类型
  - provider 通过 options 注入 `xr` runtime，不从业务 facade 暴露原生 WebXR 对象
  - `sessionInit` 会在 request session 前 clone required / optional features
  - reference-space runtime binding 映射到 `session.requestReferenceSpace()`
  - input-source runtime binding 按 handedness / targetRayMode / profile 从 `session.inputSources` 中匹配
  - hit-test runtime binding 基于已解析 reference space 创建 `session.requestHitTestSource()`
  - stop / failure rollback 会取消 hit-test source、清理 runtime binding，并调用 `session.end()`
  - `createWebXRRuntimeProvider()` 与相关类型已从 core index 公开导出
  - 新增 `tests/xr-manager.test.ts` 覆盖 WebXR prototype 成功链路与 hit-test setup failure rollback
- 当前推荐口径：
  - F5 已从 Basic dogfood adapter 推进到 WebXR runtime provider prototype
  - `XRManager` state/facade 仍保持 snapshot-only，不暴露 `XRSession / XRReferenceSpace / XRHitTestSource`
  - F5 当前可视为 alpha 级 provider path
- 当前下一次开始节点建议：
  - 补 F5 example / browser smoke 文档，说明 secure context、权限与真实设备验证边界
  - 或进入 F6 Examples / Automation，把 F1-F5 provider alpha path 汇总成可复跑 smoke workflows
- 本轮已验通：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/xr-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`

## 60. 2026-05-14 F6 Provider Smoke Follow-up

- 本轮先提交了 F4/F5 provider adapters：
  - `cb3b425 feat: advance phase f provider adapters`
- 随后启动 F6 Examples / Automation，已完成第一笔 provider smoke 消费层：
  - `apps/playground/src/phase-e-scenarios.ts` 新增 `provider-smoke-suite`
  - `apps/playground/src/phase-e-dogfood-workflows.ts` 新增 `provider-alpha-smoke`
  - `apps/playground/src/phase-e-dogfood-artifacts.ts` 新增 provider alpha smoke markdown / JSON artifacts
  - `apps/playground/src/phase-e-dogfood-actions.ts` 新增 provider smoke copy markdown / download JSON actions
  - dogfood report runtime context 新增 `providers` 字段
  - playground telemetry 新增 provider mode 行
  - TSL playground sample graph 挂载 `createBasicTSLProvider()`，让 provider smoke 覆盖 TSL attachment
- 当前推荐口径：
  - F6 已启动
  - 当前第一笔不是独立 CI automation，而是复用 playground registry 的可执行 provider smoke workflow/artifact
  - provider report 现在能在 JSON / markdown / text 中读到 provider mode
- 当前下一次开始节点建议：
  - 继续 F6：把 provider smoke 固化成更明确的 automation guide / browser smoke guide
  - 或补一条真实浏览器 WebXR smoke 文档，明确 secure context、权限、设备和 fallback 口径
- 本轮已验通：
  - `pnpm --filter playground run build`

## 61. 2026-05-14 F6 Provider Smoke Guide Follow-up

- 本轮继续推进 F6 文档化：
  - 新增 `docs/zh/cerebro3d-phase-f-provider-smoke-guide.md`
  - `docs/zh/README.md` 已加入该 guide
  - `docs/zh/cerebro3d-phase-f-checklist.md` 已加入该 guide 引用与更新记录
- guide 当前覆盖：
  - `provider-smoke-suite`
  - `provider-alpha-smoke`
  - `run-provider-smoke-copy-markdown`
  - `run-provider-smoke-download-json`
  - `provider-alpha-smoke-markdown`
  - `provider-alpha-smoke-json`
  - report `runtimeContext.providers` 读取建议
  - no-selection / with-selection 两种手工 smoke 路径
  - 后续 browser automation 的 allowed blocked step 建议
- 当前推荐口径：
  - F6 已从 playground workflow/artifact 推进到可交接 guide
  - 下一步如果继续 F6，可做 browser smoke automation 或把 provider smoke JSON 产物接入更正式的脚本/CI 入口

## 62. 2026-05-14 F6 Provider Smoke Evaluator Follow-up

- 本轮继续把 provider smoke 往可脚本化推进：
  - 新增 `apps/playground/src/phase-f-provider-smoke.ts`
  - 新增 `evaluatePhaseFProviderSmokeReport(report)`
  - 收口 canonical scenario id、workflow id、allowed blocked step labels、provider keys
  - evaluator 返回 `automationReady`、unexpected failed/blocked steps、missing provider keys、provider modes 与 summary
  - playground Dogfood Report 区域新增 `Provider smoke automation signal`
  - `docs/zh/cerebro3d-phase-f-provider-smoke-guide.md` 已补 evaluator 使用说明
- 当前推荐口径：
  - F6 已具备 playground workflow/artifact、guide、纯函数 evaluator 三层入口
  - 下一步可把 browser smoke 做成真实自动化执行层，或先提交当前 F6 批次
- 本轮已验通：
  - `pnpm --filter playground run build`

## 63. 2026-05-14 F6 Provider Smoke CLI Follow-up

- 本轮继续把 F6 provider smoke 接到脚本化入口：
  - 新增 `apps/playground/scripts/evaluate-phase-f-provider-smoke.mjs`
  - `apps/playground/package.json` 新增 `smoke:provider-report`
  - 支持从文件或 stdin 读取 dogfood report JSON
  - 输出 evaluation JSON
  - `automationReady=false` 时返回非 0 exit code
- 当前 exit code 约定：
  - `0`：provider smoke report 匹配且 automation-ready
  - `1`：provider smoke 已运行但存在 unexpected failed/blocked 或 provider key 缺失
  - `2`：provider smoke 未运行或输入无效
- 本轮已验通：
  - `pnpm --filter playground run build`
  - 正向内联 provider smoke JSON 返回 `0`
  - unexpected failed 内联 JSON 返回 `1`
- 当前推荐口径：
  - F6 已具备 playground workflow/artifact、guide、UI evaluator、纯函数 evaluator、CLI evaluator
  - 下一步可以提交当前 F6 批次，或继续补 browser automation 执行层

## 64. 2026-05-14 F6 Provider Smoke Fixture Follow-up

- 本轮继续补 F6 automation 可验证性：
  - 新增 `apps/playground/smoke/phase-f-provider-smoke-ready.report.json`
  - 新增 `apps/playground/smoke/phase-f-provider-smoke-unexpected-failed.report.json`
  - 新增 `apps/playground/scripts/selftest-phase-f-provider-smoke.mjs`
  - `apps/playground/package.json` 新增 `smoke:provider-report:fixture`
  - `apps/playground/package.json` 新增 `smoke:provider-report:selftest`
  - `apps/playground/README.md` 已加入 Phase F provider smoke / CLI / selftest 说明
- selftest 避免在当前沙箱中二次 spawn Node，直接 import evaluator 逻辑并读取 fixture。
- 本轮已验通：
  - `pnpm --filter playground run smoke:provider-report:fixture`
  - `pnpm --filter playground run smoke:provider-report:selftest`

## 65. 2026-05-14 F6 Provider Smoke Manifest Follow-up

- 本轮继续收敛 provider smoke contract：
  - 新增 `apps/playground/smoke/phase-f-provider-smoke.manifest.json`
  - manifest 包含 scenario id、workflow id、artifact ids、provider keys、allowed blocked steps、exit codes
  - CLI evaluator 改为从 manifest 读取判定约定
  - CLI evaluation 输出新增 manifest 摘要
  - TS evaluator 同步导出 `PHASE_F_PROVIDER_SMOKE_MANIFEST`
  - README / provider smoke guide / phase F checklist 已补 manifest 说明
- 本轮已验通：
  - `pnpm --filter playground run smoke:provider-report:fixture`
  - `pnpm --filter playground run smoke:provider-report:selftest`
  - `pnpm --filter playground run build`

## 66. 2026-05-14 F2 Compute Provider Dispatch Result Follow-up

- 本轮继续推进 F2 compute provider observability：
  - `ComputeProvider.dispatchTask()` 可返回 `ComputeProviderDispatchResult`
  - `ComputeTaskSnapshot` 新增 `lastDispatchResult`
  - manager 会归一化 status / label / metrics / messages，并拒绝非法 metric、workgroupCount、messages
  - `BasicComputeProvider` 默认回传 completed dispatch result
  - `WebGPUComputeProvider` 默认回传 completed/deferred dispatch result 与 bind group / workgroup / submitted command buffer 指标
  - public index 已导出 dispatch result / metrics 类型
- playground / F6 smoke 已接入：
  - dogfood compute label 新增 `dispatch:<status>`
  - provider smoke 新增 `Compute provider dispatch result`
  - smoke manifest / TS evaluator 允许旧 adapter 在缺少 dispatch result 时 blocked
  - provider smoke guide 与 Phase F checklist 已同步
- 当前推荐口径：
  - F2 已从 provider dispatch path 推进到 dispatch result observability
  - F6 自动化现在能验证 compute provider 执行层结果，但仍保持 facade-only，不暴露 GPU runtime object
- 本轮已验通：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run smoke:provider-report:selftest`
  - `pnpm --filter playground run build`

## 67. 2026-05-14 F3 TSL Provider Activation Result Follow-up

- 本轮继续推进 F3 TSL provider observability：
  - `TSLProvider.compileGraph()` 可返回 `TSLProviderActivationResult`
  - `TSLGraphSnapshot` 新增 `lastActivationResult`
  - manager 会归一化 status / label / metrics / messages，并拒绝非法 metric 或 messages
  - manager 会在 activation 成功后补齐 material binding、runtime binding、material override、applied object、duration 等稳定 facade 指标
  - `BasicTSLProvider` 默认回传 compiled activation result
  - public index 已导出 activation result / metrics 类型
- playground / F6 smoke 已接入：
  - dogfood TSL label 新增 `activation:<status>`
  - provider smoke 新增 `TSL provider activation result`
  - smoke manifest / TS evaluator 允许旧 adapter 在缺少 activation result 时 blocked
  - provider smoke guide 与 Phase F checklist 已同步
- 当前推荐口径：
  - F3 已从 provider lifecycle scaffold 推进到 activation result observability
  - F6 自动化现在能验证 TSL provider 执行层结果，但仍保持 facade-only，不暴露 Three.js material / node graph runtime object

## 68. 2026-05-15 F4 WebGPU PostFX Provider Apply Result Follow-up

- 本轮继续推进 F4 WebGPU PostFX provider observability：
  - `WebGPUPostFXProvider.applyEffect()` 可返回 `WebGPUPostFXProviderApplyResult`
  - `WebGPUPostFXEffectSnapshot` 新增 `lastApplyResult`
  - manager 会归一化 status / label / metrics / messages，并拒绝非法 metric 或 messages
  - manager 会在 enable 成功后补齐 pipeline、post-processing、duration 等稳定 facade 指标
  - `createBasicWebGPUPostFXProvider()` 默认回传 applied apply result
  - `createWebGPUPostFXProvider()` 默认回传 applied/deferred apply result，并包含 compute/render pipeline、submitted command buffer、GPU error 等稳定指标
  - public index 已导出 apply result / metrics 类型
- playground / F6 smoke 已接入：
  - dogfood WebGPU PostFX label 新增 `apply:<status>`
  - provider smoke 新增 `WebGPU PostFX provider apply result`
  - smoke manifest / TS evaluator 允许旧 adapter 在缺少 apply result 时 blocked
  - provider smoke guide 与 Phase F checklist 已同步
- 当前推荐口径：
  - F4 已从 WebGPU command/error-scope provider path 推进到 apply result observability
  - F6 自动化现在能验证 PostFX provider 执行层结果，但仍保持 facade-only，不暴露 GPU command encoder / render pass / pipeline runtime object

## 69. 2026-05-15 F5 XR Runtime Provider Start Result Follow-up

- 本轮继续推进 F5 XR runtime provider observability：
  - `XRRuntimeProvider.requestSession()` 可返回 `XRProviderStartResult`
  - `XRSessionSnapshot` 新增 `lastStartResult`
  - manager 会归一化 status / label / metrics / messages，并拒绝非法 metric 或 messages
  - manager 会在 start 成功后补齐 capability binding、runtime binding、resolved runtime binding、required/optional capability、duration 等稳定 facade 指标
  - `createBasicXRRuntimeProvider()` 默认回传 started start result
  - `createWebXRRuntimeProvider()` 默认回传 started start result 与 WebXR session request 信息
  - public index 已导出 start result / metrics 类型
- playground / F6 smoke 已接入：
  - dogfood XR label 新增 `start:<status>`
  - provider smoke 新增 `XR provider start result`
  - dogfood report `runtimeContext.providers.xr` 现在会带上 `start:<status>`
  - provider smoke evaluator 新增 `providerResultSignals` / `missingProviderResultSignals`
  - smoke manifest / TS evaluator 允许旧 adapter 在缺少 start result 时 blocked
  - ready fixture 已同步 `XR provider start result`，fixture/selftest 仍为 automation-ready
  - provider smoke guide 与 Phase F checklist 已同步
- 当前推荐口径：
  - F5 已从 WebXR session/runtime binding prototype 推进到 start result observability
  - F6 自动化现在能验证 XR provider 执行层结果，但仍保持 facade-only，不暴露 XRSession / reference space / hit-test source runtime object

## 70. 2026-05-15 F6 Provider Result Coverage Follow-up

- 已先提交当前 F5/F6 批次：
  - `2cfe2cb feat: add xr provider start results`
- 随后继续收口 F6 browser automation / provider result coverage：
  - TS evaluator 新增 `providerResultCoverage`
  - CLI evaluator 新增同名 coverage 摘要
  - browser smoke runner 输出顶层 `providerResultCoverage`
  - CLI evaluator / browser smoke runner 新增可选 `--min-provider-result-coverage <n|all>` 门槛，默认关闭
  - playground automation signal 展示 coverage summary
  - selftest 覆盖 ready fixture 的 coverage 摘要与可选 coverage gate
- 当前口径：
  - `providerResultCoverage` 是自动化观测项，用于快速看到 provider result signal 覆盖面
  - 缺失 result signal 不单独影响 `automationReady`；只有显式传入 coverage gate 参数时才会因覆盖不足返回非 0
- 下一步建议：
  - 继续扩大 ready fixture / browser smoke 场景中的实际 result signal 覆盖，优先让 Compute / WebGPU PostFX 在合适 backend 下产出 `dispatch:` / `apply:` 信号
  - 或把 browser smoke 输出接入 CI-adjacent artifact 保存路径

## 71. 2026-05-15 F6 Browser Smoke Selection Prep Follow-up

- 本轮继续推进 browser automation 执行层：
  - `SelectionFacade` 新增 `selectByName(name)`
  - `SelectionManager` 新增 programmatic `select(selection)`，仍复用稳定 selection snapshot contract
  - `EngineKernel.selectSceneObjectByName()` 负责将 scene object 转为 selection snapshot
  - browser automation bridge 支持 `prepareSelectionName`
  - browser smoke runner 新增 `--prepare-selection <name>`
  - browser automation bridge / runner 新增 `--load-model-url` 与 `--load-model-extension`，通过公开 assets facade 加载外部 fixture model
  - 新增 `apps/playground/public/fixtures/phase-f-provider-smoke.obj`
  - browser smoke runner 新增 `--use-provider-smoke-fixture`
  - evaluator 可以从 passed smoke steps 中提取 result signal，例如 Physics step metrics
- 当前口径：
  - `--prepare-selection` 只通过 stable facade 准备选中态，不访问 Three.js raw object
  - `--load-model-url` 只通过 `engine.assets.loadModelFromURL()`，不在 automation bridge 中创建私有 scene object
  - `--use-provider-smoke-fixture` 会加载内置 OBJ fixture 并选择 `PhaseFProviderSmokeFixture`
  - 默认无模型场景仍会让 TSL / Physics selection precondition 走 expected blocked
- 本轮验证：
  - `pnpm --filter playground run smoke:provider-browser:serve -- --use-provider-smoke-fixture --min-provider-result-coverage 2`
  - 结果为 `automationReady=true`
  - `providerResultCoverage=2/5`
  - `providerResultSignals.physics="step metrics"`
- 下一步建议：
  - 若要继续提升到 `3/5+`，优先在 WebGPU-capable browser run 中覆盖 Compute `dispatch:` 或 WebGPU PostFX `apply:`

## 72. 2026-05-15 F6 WebGPU Browser Smoke Coverage Follow-up

- 已提交上一批 F6 自动化收口：
  - `b12a05c feat: add provider smoke coverage automation`
- 本轮继续推进 `3/5+` coverage：
  - playground 新增 `?backend=auto|webgl|webgpu` 读取逻辑
  - browser smoke runner 新增 `--backend <auto|webgl|webgpu>`
  - runner 输出新增 `requestedBackend`
- 已验证命令：
  - `pnpm --filter playground run smoke:provider-browser:serve -- --backend webgpu --use-provider-smoke-fixture --min-provider-result-coverage 3`
- 当前验证结果：
  - `automationReady=true`
  - `providerResultCoverage=5/5`
  - `providerResultSignals.tsl="activation:applied"`
  - `providerResultSignals.compute="dispatch:completed"`
  - `providerResultSignals.webgpuPostfx="apply:applied"`
  - `providerResultSignals.xr="start:started"`
  - `providerResultSignals.physics="step metrics"`
- 注意：
  - 首次验证时 playground build 因 `RenderBackendStrategy` 未从 core index 导出失败，已改为 playground 本地类型 `PlaygroundRequestedBackend`。
  - 继续前建议重新跑 `pnpm --filter playground run build` 与上述 browser smoke。

## 73. 2026-05-15 F6 Alpha Acceptance Follow-up

- 本轮继续收口 F6 browser automation / coverage gate 口径：
  - browser smoke runner 的 `--min-provider-result-coverage` 与离线 evaluator 统一为 `0..5` 或 `all`
  - 超过 provider result signal 总数会直接报错，避免 CLI evaluator 与 browser runner 参数语义不一致
  - browser smoke runner 输出新增 `ok` / `suggestedExitCode` / `reasons`，完整 JSON 与 summary JSON 都可直接被脚本消费
  - CLI evaluator 与 browser runner 共享 `resolveProviderSmokeRunOutcome(evaluation, coverageGate)`，避免两条入口各自维护退出码与原因规则
  - CLI evaluator 与 browser runner 共享 `parseCoverageMinimum(value)`，避免 coverage gate 参数解析分叉
  - `phase-f-provider-smoke.manifest.json` 新增 `outputSchemaVersion`、`runOutcomeReasons`、`coverageGate`、`outputFields` 与 `browserSummaryFields` contract
  - browser smoke runner 新增 `--summary-only`，stdout 输出精简 evaluation；`--output` 仍保存完整 report / evaluation JSON
  - browser smoke runner 新增 `--summary-output <path>`，可单独保存轻量 summary artifact，并与完整 `--output <path>` 同时使用
  - browser smoke runner 新增 `smoke:provider-browser:selftest`，无需启动浏览器即可覆盖 coverage 参数边界与 summary 输出结构
  - playground 新增 `smoke:provider-browser:webgpu-fixture` 专用入口，等价于 WebGPU backend + 内置 OBJ fixture + coverage gate + 精简 stdout 的 browser smoke 验证路径
  - Phase F checklist 总览将 F6 从 `started` 更新为 `alpha`
  - provider smoke guide 的验收口径更新为 alpha 收口：workflow / artifact / evaluator / browser runner / backend request / fixture selection / coverage gate 均已具备
  - playground README 补充 WebGPU fixture 路径当前可达到 `5/5 provider result signals covered`
- 当前推荐口径：
  - 阶段 F 已可标记为 alpha complete，F6 已具备 provider smoke workflow / artifact / evaluator / browser automation 的 alpha 验收闭环
  - 在支持 WebGPU 的浏览器环境中，内置 OBJ fixture 可以验证 F1-F5 provider result signal 覆盖面
  - coverage gate 仍是显式开启项，不默认影响 `automationReady`
- 继续建议：
  - 重新跑 `pnpm --filter playground run smoke:provider-report:selftest`
  - 重新跑 `pnpm --filter playground run build`
  - 如果本机浏览器支持 WebGPU，再跑 `pnpm --filter playground run smoke:provider-browser:serve -- --backend webgpu --use-provider-smoke-fixture --min-provider-result-coverage 3`

## 74. 2026-05-19 Phase G Provider Hardening Start

- 已提交阶段 F alpha complete 文档收口：
  - `c5060a0 docs: mark phase f alpha complete`
- 本轮启动下一阶段文档：
  - 新增 `docs/zh/cerebro3d-phase-g-provider-hardening-checklist.md`
  - 阶段 G 定义为 provider hardening 阶段
  - 推荐优先级：G1 Physics Hardening -> G6 Automation / CI-adjacent -> G2 Compute -> G4 WebGPU PostFX -> G3 TSL -> G5 XR
  - G1 首批建议：contact pair fixture、collision/material/filter 深测、provider state observability、joint / sensor 评估
- `docs/zh/cerebro3d-task-plan.md` 已加入 Phase F / Phase G 文档引用。
- 当前推荐下一步：
  - 从 G1.1 Physics contact pair fixture 开始实现；
  - 同步让 provider smoke 或新的 hardening smoke 能把 `Physics provider contacts` 从 expected blocked 推进到 passed。

## 75. 2026-05-20 Phase G G1.1 Physics Contact Pair Start

- 已提交 Phase G 启动文档：
  - `a51e5be docs: start phase g provider hardening`
- 本轮开始 G1.1 Physics contact pair fixture：
  - 新增 `apps/playground/public/fixtures/phase-g-physics-contact-pair.obj`
  - 新增 `preparePhaseGPhysicsContactPair(...)`
  - 新增 `phase-g-physics-hardening` scenario
  - 新增 playground automation bridge 方法 `runPhysicsHardening(...)`
  - 新增 `apps/playground/scripts/run-phase-g-physics-hardening-browser-smoke.mjs`
  - 新增 `apps/playground/smoke/phase-g-physics-hardening-smoke.manifest.json`
  - 新增 package script：`smoke:physics-hardening-browser:serve`
- 当前 G1.1 验收口径：
  - contact pair fixture 通过 stable assets / selection / transform facade 准备
  - physics body 只通过 physics facade 注册
  - scenario 验证 contact report、body state、step metrics、debug lines
  - 不暴露 Three.js / Rapier runtime object
- 已验证：
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter playground run build`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run smoke:provider-report:selftest`
  - `pnpm --filter playground run smoke:provider-browser:selftest`
  - `pnpm --filter playground run smoke:physics-hardening-browser:serve`
- 当前真实 browser hardening 结果：
  - `8 passed / 0 blocked / 0 failed`
  - `hardeningReady=true`
- 当前推荐下一步：
  - 提交当前 G1.1 批次；
  - 继续 G1.2 collision / material / filter 深测；
  - 保持所有后续 hardening 检查只输出 snapshot / diagnostics，不暴露 provider runtime object。

## 76. 2026-05-20 Phase G G1.2 Physics Material Filter Contract

- 本轮推进 G1.2 collision / material / filter 深测：
  - `PhysicsProviderBodyState` 新增 material / filter snapshot。
  - `PhysicsBodyProviderStateSnapshot` 新增 material / filter snapshot。
  - `PhysicsManager` 新增 provider body state material / filter snapshot 校验。
  - `RapierPhysicsProvider` 在 body state 中回传 material / filter snapshot。
  - 新增/扩展 core 测试覆盖 provider material / filter snapshot 回流与非法 snapshot diagnostics。
- 当前约束：
  - 仍然只输出普通 snapshot 数据。
  - 不暴露 Rapier collider / rigidBody / world runtime object。
- 已验证：
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`
  - `git diff --check`
- 已继续把 browser hardening 输出补充为 material / filter 观测步骤：
  - `Physics hardening material snapshot`
  - `Physics hardening filter snapshot`
- 当前真实 browser hardening 结果：
  - `10 passed / 0 blocked / 0 failed`
  - `hardeningReady=true`
- 当前推荐下一步：
  - 提交 G1.2 批次；
  - 继续 G1.3 provider state observability，把 contact pair summary 沉淀到 smoke output。

## 77. 2026-05-22 Phase G G1.3 Physics Observability Summary

- 本轮推进 G1.3 provider state observability：
  - `run-phase-g-physics-hardening-browser-smoke.mjs` summary 新增 `observabilitySummary`
  - manifest summary fields 新增 `observabilitySummary`
- 当前 `observabilitySummary` 输出：
  - `providerMode`
  - `runtimeLabel`
  - `contactEvents`
  - `bodyStates`
  - `materialSnapshots`
  - `filterSnapshots`
  - `debugLines`
  - `stepMetrics`
  - `cleanup`
- 已验证：
  - `pnpm --filter playground run build`
  - `node --check apps/playground/scripts/run-phase-g-physics-hardening-browser-smoke.mjs`
  - `pnpm --filter playground run smoke:physics-hardening-browser:serve`
  - `git diff --check`
- 当前真实 browser summary：
  - `10 passed / 0 blocked / 0 failed`
  - `contactEvents=1`
  - `bodyStates=1`
  - `materialSnapshots=1`
  - `filterSnapshots=1`
  - `debugLines=30`
  - `stepMetrics=true`
- 当前推荐下一步：
  - 提交 G1.3 批次；
  - 继续 G1.4 joint / sensor contract proposal；
  - 或先把 G1.1-G1.3 合并整理为 G1 alpha complete 文档口径。

## 78. 2026-05-22 Phase G G1.4 Joint Sensor Contract Proposal

- 本轮推进 G1.4 joint / sensor 评估：
  - 新增 `docs/zh/cerebro3d-phase-g-physics-joint-sensor-contract-proposal.md`
  - Phase G checklist 已标记 G1.4 为 `contract proposal ready`
  - task plan 已加入 G1.4 proposal 文档引用
- proposal 当前明确：
  - joint definition / snapshot / provider state 草案
  - sensor / trigger event 草案
  - diagnostics context 草案
  - provider adapter 可选方法草案
  - 暂不暴露 Rapier runtime object
- 当前推荐下一步：
  - 运行文档级检查后提交 G1.4 proposal；
  - 将 G1.1-G1.4 汇总为 G1 alpha complete；
  - 下一阶段可进入 G6 automation / CI-adjacent，或按计划继续 G2 Compute Hardening。

## 79. 2026-05-22 Phase G G1 Alpha Complete

- G1 Physics Hardening 当前标记为 `alpha complete`。
- 已完成：
  - G1.1 contact pair fixture / browser smoke
  - G1.2 material / filter snapshot hardening
  - G1.3 hardening observability summary
  - G1.4 joint / sensor contract proposal
- 当前真实 browser smoke 口径：
  - `pnpm --filter playground run smoke:physics-hardening-browser:serve`
  - `10 passed / 0 blocked / 0 failed`
  - `hardeningReady=true`
- Phase G 当前建议下一步：
  - G6 Automation / CI-adjacent
  - 将 F6 / G1 smoke contract 整理为更正式的 CI-adjacent workflow
  - 之后继续 G2 Compute Hardening

## 80. 2026-05-27 Phase G G6 CI-adjacent Workflow Start

- 本轮开始 G6 Automation / CI-adjacent：
  - 新增 `apps/playground/smoke/phase-g-ci-adjacent-workflow.manifest.json`
  - 新增 `apps/playground/scripts/run-phase-g-ci-adjacent-workflow.mjs`
  - 新增 `apps/playground/scripts/selftest-phase-g-ci-adjacent-workflow.mjs`
  - 新增 package script：`smoke:ci-adjacent`
  - 新增 package script：`smoke:ci-adjacent:selftest`
- workflow 当前串联：
  - F6 provider browser smoke
  - G1 physics hardening browser smoke
- workflow artifact policy 已声明：
  - `--output`
  - `--summary-output`
  - `--summary-only`
  - required fields：`outputSchemaVersion`、`ok`、`suggestedExitCode`、`reasons`
- 已验证：
  - `pnpm --filter playground run smoke:ci-adjacent:selftest`
  - `pnpm --filter playground run smoke:ci-adjacent -- --artifact-dir smoke/artifacts/phase-g-ci-adjacent-latest --summary-output smoke/artifacts/phase-g-ci-adjacent-latest/summary.json`
- 当前 aggregate workflow 结果：
  - `2 passed / 0 failed / 2 total`
  - `ok=true`
  - F6 provider browser smoke：`ok=true`
  - G1 physics hardening browser smoke：`ok=true`
- 当前推荐下一步：
  - 提交当前 G6 aggregate workflow 批次；
  - 继续增加 manifest-driven summary validation / artifact retention policy；
  - 或进入 G2 Compute Hardening。

## 81. 2026-05-27 Phase G G6 Summary Contract Validation

- 本轮继续推进 G6 Automation / CI-adjacent：
  - `run-phase-g-ci-adjacent-workflow.mjs` 已读取每个子 smoke manifest 声明的 summary fields。
  - aggregate runner 现在会把子 summary 缺失字段标记为 `summary-field-missing`。
  - step `ok` 需要同时满足子 runner exit code 为 0、success field 为真、summary fields 无缺失。
  - step result 新增 `missingSummaryFields`，用于定位缺失的 artifact contract 字段。
- `selftest-phase-g-ci-adjacent-workflow.mjs` 已补 summary field validation 正负向验证。
- Phase G checklist 已把 G6 状态更新为 `in progress`，并记录 manifest-driven summary validation。
- 下一步建议：
  - 跑完整 `smoke:ci-adjacent` 聚合验证；
  - 提交当前 G6 validation 批次；
  - 之后继续 artifact retention policy，或进入 G2 Compute Hardening。

## 82. 2026-05-27 Phase G G2 Compute Multi-dispatch Start

- 已提交 G6 summary validation 批次：
  - `633e829 feat: validate phase g ci adjacent summaries`
- 本轮开始 G2 Compute Hardening：
  - `ComputeTaskDefinition` 新增可选 `dispatches`，不破坏既有单 `dispatch`。
  - `ComputeProviderDispatchContext`、`ComputeTaskRunContext` 与 task snapshot 已输出 `dispatches`。
  - provider dispatch metrics 新增 `dispatchCount`。
  - `createBasicComputeProvider()` 默认 result 已输出 `dispatchCount`。
  - `createWebGPUComputeProvider({ autoDispatch: true })` 已支持一个 task 顺序编码多个 compute dispatch，并在 runtime 中输出 `commandBuffers` / `dispatchRuntimes`。
- 已新增 compute 单测：
  - multi-dispatch WebGPU auto-dispatch 会顺序创建 shader module / pipeline / command encoder，并提交多个 command buffer。
- 已验证：
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
- 下一步建议：
  - 跑全量 core test 与 playground build；
  - 继续把 G2 multi-dispatch result 接入 playground/browser smoke，形成可自动化区分的 hardening signal。

## 83. 2026-05-27 Phase G G2 Compute Browser Hardening Smoke

- 已提交 G2 multi-dispatch contract 批次：
  - `0b447ed feat: start phase g compute hardening`
- 本轮继续把 G2 接入 browser automation：
  - playground 新增 `phase-g-compute-hardening` scenario。
  - `PHASE_E_DOGFOOD_IDS` 新增 `computeHardeningTask`。
  - compute hardening task 使用 `dispatches` 声明两个 dispatch pass。
  - scenario 验证 task registration、multi-dispatch contract、provider result `dispatchCount >= 2`。
  - automation bridge 新增 `runComputeHardening()`。
  - 新增 `apps/playground/scripts/run-phase-g-compute-hardening-browser-smoke.mjs`。
  - 新增 `apps/playground/smoke/phase-g-compute-hardening-smoke.manifest.json`。
  - `apps/playground/package.json` 新增：
    - `smoke:compute-hardening-browser`
    - `smoke:compute-hardening-browser:serve`
  - G6 CI-adjacent workflow 已串联 F6 / G2 / G1 三条 smoke。
- 当前验证：
  - `pnpm --filter playground run smoke:compute-hardening-browser:serve`
    - `2 passed / 1 blocked / 0 failed`
    - `expectedBlocked=true`
    - `ok=true`
  - `pnpm --filter playground run smoke:ci-adjacent -- --artifact-dir smoke/artifacts/phase-g-ci-adjacent-latest --summary-output smoke/artifacts/phase-g-ci-adjacent-latest/summary.json`
    - `3 passed / 0 failed / 3 total`
    - F6 provider smoke `ok=true`
    - G2 compute hardening smoke `ok=true` with `expected-blocked`
    - G1 physics hardening smoke `ok=true`
- 下一步建议：
  - 清理 ignored smoke artifacts；
  - 提交 G2 browser hardening smoke 批次；
  - 之后继续 G2 command reuse / async GPU error reporting，或开始 G4 WebGPU PostFX hardening。

## 84. 2026-05-27 Phase G G2 Compute Provider Diagnostics / Reuse

- 本轮继续推进 G2 Compute Hardening：
  - `ComputeProviderDispatchMetrics` / snapshot 新增 provider diagnostics 字段：
    - `createdPipelineCount`
    - `reusedPipelineCount`
    - `createdBindGroupLayoutCount`
    - `reusedBindGroupLayoutCount`
    - `createdBindGroupCount`
    - `reusedBindGroupCount`
    - `gpuErrorCount`
  - `createWebGPUComputeProvider()` 新增 opt-in reuse 开关：
    - `reusePipelines`
    - `reuseBindGroupLayouts`
    - `reuseBindGroups`
  - provider runtime context 新增结构化 `metrics`、`gpuErrorScope`、`gpuErrors`，不把原始 GPU runtime 暴露到 facade snapshot。
  - WebGPU compute device contract 新增 `pushErrorScope / popErrorScope`。
  - `createWebGPUComputeProvider()` 新增 `errorScope / awaitErrorScope`，可等待 async GPU error scope 并把错误归一成 ComputeManager task failure。
  - public exports 已补新增 WebGPU compute provider 类型。
- 已新增 compute 单测：
  - multi-dispatch 中 pipeline / bind group layout / bind group reuse metrics。
  - awaited GPU error scope failure path。
- 已验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/compute-manager.test.ts`
- 下一步建议：
  - 跑 core typecheck / full core test / playground build；
  - 提交当前 G2 diagnostics / reuse 批次；
  - 继续 G2 browser smoke summary 扩展，或转入 G3 / G4 hardening。

## 85. 2026-05-27 Phase G G2 Compute Diagnostics Browser Summary

- 已提交 G2 diagnostics / reuse 批次：
  - `350a706 feat: harden phase g compute diagnostics`
- 本轮继续收口 G2 browser automation：
  - `phase-g-compute-hardening` scenario 新增 `Compute hardening diagnostics summary` step。
  - expected-blocked runtime 下也会输出 diagnostics step，避免 manifest required step 缺失。
  - `run-phase-g-compute-hardening-browser-smoke.mjs` 会解析 diagnostics detail：
    - `createdPipelineCount`
    - `reusedPipelineCount`
    - `createdBindGroupLayoutCount`
    - `reusedBindGroupLayoutCount`
    - `createdBindGroupCount`
    - `reusedBindGroupCount`
    - `gpuErrorCount`
  - smoke runner 清理逻辑新增 child process termination wait / unref，避免 Vite/Chrome 子进程在超时或清理阶段拖住命令退出。
  - `phase-g-compute-hardening-smoke.manifest.json` 已把 diagnostics step 加入 required step labels。
- 已验证：
  - `node --check apps/playground/scripts/run-phase-g-compute-hardening-browser-smoke.mjs`
  - `pnpm --filter playground run build`
  - `node apps/playground/scripts/run-phase-g-compute-hardening-browser-smoke.mjs --serve --summary-only --timeout-ms 30000`
    - `2 passed / 2 blocked / 0 failed`
    - `expectedBlocked=true`
    - `ok=true`
  - `pnpm --filter playground run smoke:ci-adjacent -- --artifact-dir smoke/artifacts/phase-g-ci-adjacent-latest --summary-output smoke/artifacts/phase-g-ci-adjacent-latest/summary.json`
    - `3 passed / 0 failed / 3 total`
    - G2 compute hardening smoke `missingSummaryFields=[]`
- 已清理 ignored smoke artifact 目录。
- 下一步建议：
  - 提交当前 G2 diagnostics browser summary 批次；
  - 继续 G2 WebGPU runtime/browser path 或切入 G3 TSL hardening。

## 86. 2026-05-27 Phase G G3 TSL Graph Detail Snapshot

- 本轮开始 G3 TSL Hardening：
  - `TSLGraphDefinition` 新增可选 `nodes`。
  - 新增稳定 facade 类型：
    - `TSLGraphNodeKind`
    - `TSLGraphNodeDefinition`
    - `TSLGraphNodeSnapshot`
  - `TSLGraphSnapshot` 新增：
    - `graphNodeCount`
    - `graphNodes`
  - `TSLProviderGraphContext` 新增 `graphNodes`，provider 可读取稳定 graph detail，但不会拿到真实 Three.js node material / graph runtime object。
  - `TSLProviderActivationMetrics` / snapshot 新增 `graphNodeCount`。
  - `BasicTSLProvider` runtime snapshot 已保存并克隆 `graphNodes`。
  - public exports 已补新增 TSL graph node 类型。
  - playground dogfood TSL graph 已声明 3 个 graph nodes。
  - Phase F provider smoke 的 TSL activation result detail 现在会输出 graph node count。
- 已新增 / 更新测试：
  - `packages/core/tests/tsl-manager.test.ts` 覆盖 graph node snapshot、provider context、BasicTSLProvider snapshot、activation metrics。
- 已验证：
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core exec vitest run tests/tsl-manager.test.ts`
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter playground run build`
  - `pnpm --filter playground run smoke:provider-browser:serve`
    - 当前默认无 selection，因此 TSL provider 仍 expected-blocked；
    - smoke 本身 `ok=true`。
- 下一步建议：
  - 提交当前 G3 graph detail snapshot 批次；
  - 继续做一个不依赖手动 selection 的 G3 TSL browser hardening scenario，让 graph detail summary 进入 CI-adjacent 自动化。

## 87. 2026-05-27 Phase G G3 TSL Browser Hardening Smoke

- 已提交 G3 graph detail snapshot 批次：
  - `5f23d8e feat: start phase g tsl graph hardening`
- 本轮继续收口 G3 browser automation：
  - 新增 `phase-g-tsl-hardening` scenario。
  - automation bridge 新增 `runTSLHardening()`，支持加载 fixture、选择对象并运行 TSL hardening scenario。
  - 新增 package scripts：
    - `smoke:tsl-hardening-browser`
    - `smoke:tsl-hardening-browser:serve`
  - 新增 `apps/playground/scripts/run-phase-g-tsl-hardening-browser-smoke.mjs`。
  - 新增 `apps/playground/smoke/phase-g-tsl-hardening-smoke.manifest.json`。
  - G6 CI-adjacent workflow 新增 G3 TSL hardening browser smoke，当前聚合为 F6 / G3 / G2 / G1 四条 smoke。
- 当前 TSL smoke 默认 fixture：
  - model: `/fixtures/phase-f-provider-smoke.obj`
  - selected object: `PhaseFProviderSmokeFixture`
- 已验证：
  - `node --check apps/playground/scripts/run-phase-g-tsl-hardening-browser-smoke.mjs`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter playground run build`
  - `pnpm --filter playground run smoke:tsl-hardening-browser:serve`
    - `3 passed / 2 blocked / 0 failed`
    - `expectedBlocked=true`
    - `ok=true`
    - `observabilitySummary.graphNodeCount=3`
  - `pnpm --filter playground run smoke:ci-adjacent -- --artifact-dir smoke/artifacts/phase-g-ci-adjacent-latest --summary-output smoke/artifacts/phase-g-ci-adjacent-latest/summary.json`
    - `4 passed / 0 failed / 4 total`
    - G3 TSL hardening smoke `missingSummaryFields=[]`
- 已清理 ignored smoke artifact 目录。
- 下一步建议：
  - 提交当前 G3 TSL browser hardening smoke 批次；
  - 继续 G3 真实 Three.js node material adapter path，或开始 G4 WebGPU PostFX hardening。

## 88. 2026-05-27 Phase G G4 WebGPU PostFX Browser Hardening Start

- 已提交 G3 TSL browser hardening smoke 批次：
  - `aebbf97 feat: add phase g tsl hardening smoke`
- 本轮开始 G4 WebGPU PostFX Hardening：
  - playground 新增 `phase-g-postfx-hardening` scenario。
  - playground G4 hardening effect 绑定 1 个 compute pipeline 与 1 个 render pipeline。
  - `BasicWebGPUPostFXProvider` dogfood apply result 会输出 compute/render pipeline metrics。
  - automation bridge 新增 `runPostFXHardening()`。
  - 新增 `apps/playground/scripts/run-phase-g-postfx-hardening-browser-smoke.mjs`。
  - 新增 `apps/playground/smoke/phase-g-postfx-hardening-smoke.manifest.json`。
  - `apps/playground/package.json` 新增：
    - `smoke:postfx-hardening-browser`
    - `smoke:postfx-hardening-browser:serve`
  - G6 CI-adjacent workflow 已串联 F6 / G3 / G4 / G2 / G1 五条 smoke。
- 当前推荐下一步：
  - 已验证 G4 runner 语法、core typecheck、playground build；
  - 已验证 `pnpm --filter playground run smoke:postfx-hardening-browser:serve`：
    - `2 passed / 3 blocked / 0 failed`
    - `expectedBlocked=true`
    - `ok=true`
    - `pipelineCount=2`、`computePipelineCount=1`、`renderPipelineCount=1`
  - 已验证完整 `smoke:ci-adjacent` 聚合：
    - `5 passed / 0 failed / 5 total`
    - `ok=true`
    - F6 / G3 / G4 / G2 / G1 子 smoke 均 `missingSummaryFields=[]`
  - 下一步建议提交 G4 browser hardening start 批次；
  - 之后继续 G4 provider runtime path 的真实 WebGPU command submission / pipeline reuse hardening，或切入 G5 XR hardening。

## 89. 2026-05-27 Phase G G4 WebGPU PostFX Pipeline Reuse Metrics

- 本轮继续推进 G4 provider runtime hardening：
  - `WebGPUPostFXProviderApplyMetrics` / snapshot 新增：
    - `createdPipelineCount`
    - `reusedPipelineCount`
  - `createWebGPUPostFXProvider()` 新增 opt-in `reusePipelines`。
  - provider 会按稳定 pipeline descriptor 复用 shader / compute / render pipeline runtime。
  - 默认 apply result metrics 会输出 created / reused pipeline count。
  - playground G4 hardening metrics summary 已读取 `createdPipelines` / `reusedPipelines`。
- 已新增 core 单测：
  - `reports webgpu post-fx pipeline reuse metrics`
  - 验证两个不同 pipeline id、相同 provider descriptor 时只创建一次 GPU pipeline，第二个 runtime 计为 reused。
- 已验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/webgpu-postfx-manager.test.ts`
- 下一步建议：
  - 跑 core typecheck / playground build / G4 browser smoke；
  - 通过后提交 G4 pipeline reuse metrics 批次；
  - 之后继续 PostFX browser summary 的 command submission path，或开始 G5 XR hardening。

## 90. 2026-05-27 Phase G G4 Mixed PostFX Command Submission

- 已提交 G4 pipeline reuse metrics 批次：
  - `3408e68 feat: harden postfx pipeline reuse metrics`
- 本轮继续推进 G4 command submission contract：
  - 新增 core 单测 `auto submits mixed compute and render post-fx passes in pipeline order`。
  - 验证同一个 provider-backed PostFX effect 内，compute setup pass 会先 dispatch，render composite pass 随后 render。
  - 验证 `queue.submit` 顺序提交 2 个 command buffer。
  - 验证 apply runtime snapshot 不暴露原始 facade 外对象，只把 provider runtime 作为内部测试上下文读取。
  - 验证 apply metrics 输出：
    - `pipelineCount=2`
    - `computePipelineCount=1`
    - `renderPipelineCount=1`
    - `submittedCommandBufferCount=2`
    - `createdPipelineCount=2`
    - `reusedPipelineCount=0`
- 已验证：
  - `pnpm --filter @cerebro3d/core exec vitest run tests/webgpu-postfx-manager.test.ts`
- 下一步建议：
  - 跑 core typecheck / playground build / G4 browser smoke / CI-adjacent 聚合；
  - 通过后提交 mixed command submission 批次；
  - 之后继续把 G4 browser hardening 往真实 WebGPU backend `--backend webgpu` 专用路径推进，或切入 G5 XR hardening。

## 91. 2026-05-27 Phase G G4 WebGPU Browser Launch Path

- 已提交 mixed command submission 批次：
  - `8e6247b test: cover mixed postfx command submission`
- 本轮继续推进 G4 browser automation 的真实 WebGPU 启动路径：
  - `run-phase-g-postfx-hardening-browser-smoke.mjs` 新增 `createBrowserLaunchArgs(...)`。
  - 默认 smoke 仍保留 `--disable-gpu`，维持 WebGL expected-blocked 稳定路径。
  - 显式 `--backend webgpu` 时改为使用 `--enable-unsafe-webgpu`，且不再传 `--disable-gpu`。
  - 新增 `apps/playground/scripts/selftest-phase-g-postfx-hardening-browser-smoke.mjs`。
  - 新增 package scripts：
    - `smoke:postfx-hardening-browser:selftest`
    - `smoke:postfx-hardening-browser:webgpu`
- 当前推荐下一步：
  - 已验证 selftest / node check / playground build。
  - 已验证默认 `smoke:postfx-hardening-browser:serve` 保持 expected-blocked 稳定：
    - `2 passed / 3 blocked / 0 failed`
    - `expectedBlocked=true`
    - `ok=true`
  - 已验证显式 WebGPU 路径 `smoke:postfx-hardening-browser:webgpu`：
    - `5 passed / 0 blocked / 0 failed`
    - `hardeningReady=true`
    - `pipelineCount=2`
    - `computePipelineCount=1`
    - `renderPipelineCount=1`
    - `createdPipelineCount=2`
    - `reusedPipelineCount=0`
  - 下一步建议跑默认 CI-adjacent 聚合；
  - 通过后提交 G4 WebGPU browser launch path 批次。

## 92. 2026-05-27 Phase G G5 XR Browser Hardening Start

- 已提交 G4 WebGPU browser launch path 批次：
  - `a10aa0b feat: add postfx webgpu smoke launch path`
- 本轮开始 G5 XR Hardening：
  - playground 新增 `phase-g-xr-hardening` scenario。
  - automation bridge 新增 `runXRHardening()`。
  - 新增 `apps/playground/scripts/run-phase-g-xr-hardening-browser-smoke.mjs`。
  - 新增 `apps/playground/smoke/phase-g-xr-hardening-smoke.manifest.json`。
  - `apps/playground/package.json` 新增：
    - `smoke:xr-hardening-browser`
    - `smoke:xr-hardening-browser:serve`
  - G6 CI-adjacent workflow 已串联 F6 / G3 / G5 / G4 / G2 / G1 六条 smoke。
- 当前 XR hardening smoke 结果：
  - `5 passed / 0 blocked / 0 failed`
  - `hardeningReady=true`
  - `capabilityBindingCount=2`
  - `runtimeBindingCount=2`
  - `resolvedRuntimeBindingCount=2`
  - `requiredCapabilityCount=1`
  - `optionalCapabilityCount=1`
- 已验证：
  - `node --check apps/playground/scripts/run-phase-g-xr-hardening-browser-smoke.mjs`
  - `pnpm --filter playground run build`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter playground run smoke:xr-hardening-browser:serve`
- 下一步建议：
  - 已验证完整 `smoke:ci-adjacent` 聚合：
    - `6 passed / 0 failed / 6 total`
    - `ok=true`
    - F6 / G3 / G5 / G4 / G2 / G1 子 smoke 均 `missingSummaryFields=[]`
  - 下一步建议提交 G5 XR browser hardening start 批次；
  - 之后继续 G5 secure context / permission / device availability 文档与真实设备 smoke 条件。

## 93. 2026-05-27 Phase G G5 XR Environment Observability

- 本轮继续收口 G5 XR hardening 的环境可观测性：
  - `PhaseEDogfoodReportRuntimeContext` 新增 `xrEnvironment`。
  - playground dogfood report 会输出 `secureContext`、`xrApiAvailable`、`providerBacked`、`runtimeKind`。
  - `run-phase-g-xr-hardening-browser-smoke.mjs` 的 `observabilitySummary` 同步读取这些字段。
- 当前语义边界：
  - `providerBacked=true` / `runtimeKind=provider-smoke` 表示 provider-backed browser smoke 覆盖已成立。
  - `xrApiAvailable=true` 仅表示浏览器 WebXR API 可见。
  - 真实 headset permission、device availability 与设备 render loop 覆盖仍不是当前 smoke 的通过条件。
- 下一步建议：
  - 验证 `node --check`、playground build、XR hardening browser smoke 与 CI-adjacent 聚合；
  - 通过后提交 G5 XR environment observability 批次；
  - 后续继续补真实设备 smoke 条件文档或开展设备路径自动化。

## 94. 2026-05-27 Phase G G5 XR Real Device Preflight

- 本轮继续把 G5 XR 真机 smoke 条件前移到自动化摘要：
  - `run-phase-g-xr-hardening-browser-smoke.mjs` 新增 `realDevicePreflight`。
  - compact summary 会输出 `readyToAttempt`、`missingPreconditions`、`coverageStatus`、`uncoveredCoverage`、`deviceAvailability`、`permissionGrant`、`renderLoop`。
  - 默认 XR hardening browser smoke 仍只验证 provider-backed path，不因没有真机而失败。
  - 新增 `--require-real-device-preflight`，用于显式要求 secure context 与 WebXR API 前置条件。
- 新增 package scripts：
  - `smoke:xr-hardening-browser:selftest`
  - `smoke:xr-hardening-browser:real-device-preflight`
- manifest contract 已把 `realDevicePreflight.*` 纳入 summary field 校验。
- 语义边界：
  - `realDevicePreflight.readyToAttempt=true` 只表示可以尝试真机 smoke。
  - `coverageStatus=not-covered` 仍表示 headset device availability、permission grant、device render loop 尚未被当前自动化覆盖。
- 下一步建议：
  - 验证 XR runner selftest、XR browser smoke、CI-adjacent 聚合；
  - 通过后提交 G5 XR real-device preflight 批次；
  - 后续可继续做真实 WebXR runtime provider wiring 或真机手工/设备 smoke 文档。

## 95. 2026-05-27 Phase G G5 WebXR Runtime Opt-in Wiring

- 本轮继续把 G5 从 provider-backed smoke 往真实 WebXR runtime wiring 推进：
  - playground dogfood XR session 新增显式 `?xr-runtime=webxr` opt-in。
  - 默认仍使用 `provider-smoke`，保证本地 CI-adjacent 稳定。
  - opt-in 时通过 `createWebXRRuntimeProvider()` 从 `navigator.xr` 获取 WebXR runtime，不向业务 facade 暴露原生 WebXR 对象。
  - `run-phase-g-xr-hardening-browser-smoke.mjs` 新增 `--xr-runtime provider-smoke|webxr`。
  - compact summary 新增 `requestedXRRuntime`。
  - 新增 package script `smoke:xr-hardening-browser:webxr`。
- 语义边界：
  - `requestedXRRuntime=provider-smoke` 是默认 provider-backed automation path。
  - `requestedXRRuntime=webxr` 是浏览器 WebXR provider wiring path，可能在缺真实 runtime/session/precondition 时 expected-blocked。
  - 真实 headset device availability、permission grant 与 device render loop 仍需要后续设备 smoke 覆盖。
- 当前实测结果：
  - 默认 `smoke:xr-hardening-browser:serve` 仍为 `5 passed / 0 blocked / 0 failed`。
  - 显式 `smoke:xr-hardening-browser:webxr` 为 expected blocked：`2 passed / 3 blocked / 0 failed`。
  - WebXR opt-in 已走到浏览器 `requestSession`，当前阻塞点是 `The requested session requires user activation`。
- 下一步建议：
  - 验证默认 provider-smoke、显式 WebXR opt-in smoke 与 CI-adjacent 聚合；
  - 通过后提交 G5 WebXR runtime opt-in wiring 批次；
  - 后续继续做真机设备 smoke 文档或更细的 WebXR session/render-loop result coverage。

## 96. 2026-05-27 Phase G G5 WebXR Click Activation Smoke

- 本轮继续推进 G5 WebXR runtime path 的用户激活自动化：
  - `run-phase-g-xr-hardening-browser-smoke.mjs` 新增 `--user-activation evaluate|click`。
  - 默认仍为 `evaluate`，保持 provider-smoke 与 CI-adjacent 稳定路径不变。
  - `click` 模式会在页面注入一次性按钮，并通过 CDP `Input.dispatchMouseEvent` 触发点击，在用户手势中调用现有 `runXRHardening()` bridge。
  - compact summary 新增 `requestedUserActivation`。
  - manifest summary fields 已纳入 `requestedUserActivation`。
  - package script 新增 `smoke:xr-hardening-browser:webxr-click`。
- 语义边界：
  - click path 不暴露原生 WebXR session / reference space / hit-test source。
  - browser bridge 仍只返回 report / evaluation / snapshot 数据。
  - `requestedUserActivation=click` 仅证明自动化路径提供了用户手势，不证明 headset permission、device availability 或设备 render loop 已覆盖。
- 当前实测结果：
  - 默认 `smoke:xr-hardening-browser:serve` 仍为 `5 passed / 0 blocked / 0 failed`。
  - 显式 `smoke:xr-hardening-browser:webxr` 仍为 expected blocked：`2 passed / 3 blocked / 0 failed`，阻塞在 `requestSession` user activation。
  - 显式 `smoke:xr-hardening-browser:webxr-click` 为 expected blocked：`2 passed / 3 blocked / 0 failed`，已越过 user activation，当前阻塞在 `requestHitTestSource` 的 `hit-test` feature 不可用。
- 下一步建议：
  - 跑 playground build 与 CI-adjacent 聚合；
  - 通过后提交 G5 WebXR click activation smoke 批次；
  - 后续继续补真实设备 smoke 手工/设备执行说明，或收口 XR render-loop / permission result coverage。

## 97. 2026-05-27 Phase G G5 XR Real-device Signal Classification

- 本轮继续收口 G5 的真实设备 smoke 可观测性：
  - `realDevicePreflight` 不再只输出固定 `not-checked`。
  - 新增 `sessionStartSignal` 与 `blockingSignal`，用于解释当前 browser smoke 到了 XR 启动链路的哪一层。
  - 当前分类覆盖：
    - `provider-smoke-runtime`
    - `user-activation`
    - `hit-test-feature`
    - `permission`
    - `device-availability`
    - `render-loop-not-covered`
  - manifest summary fields 已纳入 `realDevicePreflight.sessionStartSignal` 与 `realDevicePreflight.blockingSignal`。
- 当前实测结果：
  - 默认 provider-smoke：`sessionStartSignal=provider-smoke-started`，`blockingSignal=provider-smoke-runtime`。
  - 显式 WebXR evaluate：`sessionStartSignal=user-activation-blocked`，`blockingSignal=user-activation`。
  - 显式 WebXR click：`sessionStartSignal=session-created-before-feature-block`，`blockingSignal=hit-test-feature`，`permissionGrant=granted`。
- 语义边界：
  - click path 能证明用户手势链路进入 WebXR session 创建，但仍不能证明 headset device availability 或 device render loop。
  - render loop 仍保持 `not-covered`，需要后续真机 smoke 或设备 runner 覆盖。
- 下一步建议：
  - 跑 playground build、XR smoke 三路径与 CI-adjacent 聚合；
  - 通过后提交 XR real-device signal classification 批次；
  - 后续可补真实设备 smoke 操作文档，或继续把 render-loop / frame callback 结果纳入设备路径 summary。

## 98. 2026-05-27 Phase G G5 XR Real-device Coverage Gate

- 本轮继续把 G5 真机/设备验证入口显式化：
  - `run-phase-g-xr-hardening-browser-smoke.mjs` 新增 `--require-real-device-coverage`。
  - 新增 package script `smoke:xr-hardening-browser:real-device-coverage`。
  - 该脚本固定使用 `--xr-runtime webxr --user-activation click`，用于真机/设备 smoke。
  - 默认 provider-smoke、WebXR opt-in、WebXR click、CI-adjacent 仍不要求真机 coverage。
- gate 语义：
  - 必须通过 preflight。
  - 必须使用真实 WebXR runtime。
  - 必须使用 click user activation。
  - 必须证明 permission、device availability 与 device render-loop coverage。
  - 未满足时 reasons 会保留 `real-device-coverage-incomplete`、`headset-device-availability`、`permission-grant`、`device-render-loop`、`blocking-signal:*`、`session-start:*` 等结构化原因。
- 当前本地/headless 预期：
  - `smoke:xr-hardening-browser:real-device-coverage` 应失败。
  - 这不是回归，而是显式说明当前环境未覆盖真实 headset/device render-loop。
- 下一步建议：
  - 验证新 gate 自测、预期失败输出、默认 smoke、CI-adjacent 聚合；
  - 通过后提交 real-device coverage gate 批次；
  - 后续可以补真机执行文档，或继续实现设备 render-loop result summary。

## 99. 2026-05-27 Phase G G5 XR Real-device Smoke Guide

- 本轮继续补 G5 真机 / 设备 smoke 执行说明：
  - 新增 `docs/zh/cerebro3d-phase-g-xr-real-device-smoke-guide.md`。
  - 文档区分默认 provider-backed automation、WebXR opt-in、WebXR click activation 与 strict real-device coverage gate。
  - 明确 `smoke:xr-hardening-browser:real-device-coverage` 是真机 / 设备验证入口，不进入默认 CI-adjacent。
  - 明确本地 headless 环境下 real-device coverage gate 预期失败，失败原因应保留结构化 reasons。
  - 补充 artifact 保存建议和关键字段检查清单。
- 语义边界：
  - guide 明确 browser bridge 仍只返回 report / evaluation / summary。
  - 不暴露原生 `XRSession`、`XRReferenceSpace`、`XRHitTestSource`。
  - 真机 coverage gate 是显式开启项，不改变默认 CI-adjacent 判定。
- 下一步建议：
  - 验证文档 diff / markdown 内容；
  - 通过后提交 G5 XR real-device smoke guide 批次；
  - 后续继续推进 device render-loop result summary 或回到 G6 release hardening。
