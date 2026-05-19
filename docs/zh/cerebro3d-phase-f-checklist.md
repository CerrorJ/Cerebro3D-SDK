# Cerebro3D-SDK 阶段 F 真实 Provider 接入清单

## 1. 文档目的

本文档用于把阶段 F 的目标拆成可执行 checklist，帮助团队明确：

- 阶段 F 与阶段 E 的边界
- 哪些高级能力需要从“稳定入口与受控协调”推进到“真实 provider/backend”
- 每条 provider 主线的推荐落地顺序
- 阶段 F 的验收口径、非目标与风险控制方式

本文档默认配合以下文档一起使用：

- [cerebro3d-task-plan.md](./cerebro3d-task-plan.md)
- [cerebro3d-phase-d-checklist.md](./cerebro3d-phase-d-checklist.md)
- [cerebro3d-phase-e-checklist.md](./cerebro3d-phase-e-checklist.md)
- [cerebro3d-phase-f-provider-smoke-guide.md](./cerebro3d-phase-f-provider-smoke-guide.md)
- [cerebro3d-architecture-v2.md](./cerebro3d-architecture-v2.md)
- [standards/cerebro3d-sdk-development-guidelines.md](./standards/cerebro3d-sdk-development-guidelines.md)
- [standards/cerebro3d-error-diagnostics-guidelines.md](./standards/cerebro3d-error-diagnostics-guidelines.md)

## 2. 阶段 F 定位

阶段 E 已经把高级能力纳入 SDK 的稳定架构：

- `TSLManager`
- `ComputeManager`
- `WebGPUPostFXManager`
- `XRManager`
- `PhysicsManager`

这些能力已经具备：

- facade-only 对外入口
- backend / feature gate 门槛
- 结构化错误与 diagnostics
- 首轮真实受控绑定
- runtime coordination
- metadata / profile contract
- playground dogfood 与 report / artifact 消费面
- manager / kernel / facade 级测试覆盖

阶段 F 的目标不再是继续补“入口骨架”，而是把阶段 E 的稳定入口逐步接入真实 provider/backend。

一句话定义：

> 阶段 F 是真实 provider 接入阶段：在不破坏阶段 E 稳定 facade、coordination、diagnostics 与测试契约的前提下，让高级能力开始驱动真实底层 runtime。

## 3. 阶段 F 非目标

阶段 F 不应做成一次性大爆炸式重写。

明确不做：

- 不把底层 GPU / physics / XR runtime 实例直接暴露给业务侧
- 不绕过 `CerebroEngine` facade 新增平铺 API
- 不要求第一轮 provider 覆盖所有真实引擎能力
- 不把 provider adapter 做成无边界 escape hatch
- 不为了真实能力接入而削弱 unsupported / degraded / rollback diagnostics
- 不把 playground demo 写死成唯一 provider 实现

阶段 F 的正确推进方式是：

- 先定义 provider contract
- 再接一个最小真实 provider
- 通过已有 manager 的稳定入口消费
- 保持 facade-only 和 diagnostics-first
- 每条主线都先有可回滚、可观测、可测试的最小闭环

## 4. 当前阶段结论

当前建议口径：

- 阶段 D：已完成
- 阶段 E：架构与契约层已完成一轮闭环，可视为收口
- 阶段 F：alpha complete

阶段 F 当前状态：

| 主线 | 当前状态 | 建议结论 |
| --- | --- | --- |
| F1 Physics Provider | alpha | 已接入首个最小 Rapier provider adapter，继续补真实碰撞/材质/过滤等能力 |
| F2 Compute Provider | alpha | 已完成 WebGPU compute provider adapter path，可作为 F2 当前阶段收口 |
| F3 TSL Provider | alpha | 已接入首轮 provider lifecycle 与 activation result observability，可继续接真实 TSL / node material adapter |
| F4 WebGPU PostFX Provider | alpha | 已接入 WebGPU provider prototype 与 command/error-scope path，继续补 render graph / multi-pass |
| F5 XR Runtime Provider | alpha | 已接入 WebXR runtime provider prototype，继续补真实设备 smoke / examples |
| F6 Examples / Automation | alpha | 已具备 provider smoke workflow / artifact / evaluator / browser automation；WebGPU fixture 路径可验证 5/5 provider result coverage |

## 5. 推荐落地顺序

建议阶段 F 按以下顺序推进：

1. `PhysicsProvider`
2. `ComputeProvider`
3. `TSLProvider`
4. `WebGPUPostFXProvider`
5. `XRRuntimeProvider`
6. `Examples / Automation`

原因：

- `PhysicsProvider` 最容易以 adapter 模式形成最小闭环，不强依赖浏览器 GPU 环境
- `ComputeProvider` 可以直接验证阶段 E 的 resource / runtime binding 语义
- `TSLProvider` 与材质、renderer、WebGPU backend 的耦合更高，应在 provider contract 更稳定后推进
- `WebGPUPostFXProvider` 需要明确 pass / pipeline / render graph 边界，风险高于 compute
- `XRRuntimeProvider` 依赖真实设备与浏览器能力，适合在 contract 稳定后做分层接入
- `Examples / Automation` 不应最后才做，应随每个 provider 的首轮闭环同步沉淀

## 6. F1 Physics Provider

### 6.1 目标

把 `PhysicsManager` 从当前的稳定 world / backend / body coordination，推进到可接真实物理 provider。

第一轮目标不是完整物理引擎，而是：

- 定义 provider adapter contract
- 让 `PhysicsBackendDefinition` 可以绑定一个 provider adapter
- world start / step / stop 能驱动 provider lifecycle
- body runtime binding 能被 provider 创建、同步和释放
- provider 失败能进入结构化错误与 rollback

### 6.2 推荐 provider contract

首轮建议 provider 支持：

- `createWorld(context)`
- `destroyWorld(context)`
- `createBody(context)`
- `syncBodyFromObject(context)`
- `step(context)`
- `disposeBody(context)`

首轮不要暴露：

- 底层 rigid body instance
- 底层 world instance
- 底层 collider / shape instance
- engine-specific event emitter

provider 可以持有这些对象，但只能通过 manager 维护的稳定 context 使用。

### 6.3 首轮验收

- 注册 physics backend 时可以挂 provider adapter
- `startWorld()` 会创建 provider world 并创建 body 映射
- `stepWorld()` 会调用 provider step，并刷新 body runtime snapshot
- `stopWorld()` / `dispose()` 会释放 provider world / body
- provider 任一步失败都会 rollback backend claim / body coordination
- 测试覆盖 start / step / stop / failure rollback / diagnostics

## 7. F2 Compute Provider

### 7.1 目标

把 `ComputeManager` 从当前 resource / task / runtime binding coordination，推进到可接真实 WebGPU compute provider。

第一轮目标：

- 定义 compute provider contract
- 显式承接 buffer / texture resource view
- 让 task run 可以交给 provider dispatch
- 保持业务侧只看到稳定 task facade

### 7.2 推荐 provider contract

首轮建议 provider 支持：

- `createResource(context)`
- `destroyResource(context)`
- `createRuntimeView(context)`
- `dispatchTask(context)`
- `disposeRuntimeView(context)`

首轮不直接暴露：

- `GPUBuffer`
- `GPUTexture`
- `GPUCommandEncoder`
- `GPUComputePipeline`
- bind group / bind group layout

### 7.3 首轮验收

- storage-buffer / storage-texture metadata 能映射到 provider resource descriptor
- `buffer-range` / `texture-region` 能映射到 provider runtime view
- task run 能进入 provider dispatch
- provider unavailable 时走 unsupported / degraded diagnostics
- provider failure 能释放 resource claim 与 runtime view
- 测试覆盖 resource creation、runtime view、dispatch、rollback

## 8. F3 TSL Provider

### 8.1 目标

把 `TSLManager` 从 material override / graph runtime binding coordination，推进到可接真实 TSL / node material provider。

第一轮目标：

- 定义 TSL graph provider contract
- 让 graph activation 可以构建 provider-side material graph
- 让 material binding 可以应用 provider graph 输出
- 停用时恢复原材质与 provider resource

### 8.2 推荐 provider contract

首轮建议 provider 支持：

- `compileGraph(context)`
- `createMaterialOverride(context)`
- `applyGraphToObject(context)`
- `disposeGraph(context)`

首轮不直接暴露：

- Three.js node material instance
- shader node tree
- renderer internals

### 8.3 首轮验收

- graph activation 能调用 provider compile
- material/runtime binding snapshot 能进入 provider context
- provider apply 失败能恢复材质与 owner claim
- deactivate / dispose 能释放 provider graph
- 测试覆盖 compile / apply / rollback / cleanup

## 9. F4 WebGPU PostFX Provider

### 9.1 目标

把 `WebGPUPostFXManager` 从 pipeline / post-processing coordination，推进到真实 WebGPU post-FX provider。

第一轮目标：

- 定义 WebGPU post-FX provider contract
- pipeline binding 能映射到 provider pipeline descriptor
- effect enable 能创建 provider pass 或 pipeline runtime
- effect disable 能释放 provider runtime

### 9.2 推荐 provider contract

首轮建议 provider 支持：

- `createPipeline(context)`
- `acquirePipeline(context)`
- `applyEffect(context)`
- `releasePipeline(context)`
- `disposePipeline(context)`

首轮不直接暴露：

- render graph object
- pass instance
- renderer internals
- command encoder

### 9.3 首轮验收

- pipeline kind / stage contract 能被 provider 消费
- post-processing binding 仍只通过稳定 coordinator 同步
- provider effect failure 能 rollback pipeline claim 与 post-processing binding
- 测试覆盖 provider lifecycle / rollback / diagnostics

## 10. F5 XR Runtime Provider

### 10.1 目标

把 `XRManager` 从 session / capability / runtime binding coordination，推进到真实 WebXR runtime provider。

第一轮目标：

- 定义 XR runtime provider contract
- session start / stop 能桥接真实 WebXR lifecycle
- runtime binding 能映射 reference space / input source / hit-test 语义
- 不暴露底层 `XRSession` 给业务侧

### 10.2 推荐 provider contract

首轮建议 provider 支持：

- `requestSession(context)`
- `resolveReferenceSpace(context)`
- `resolveInputSources(context)`
- `createHitTestSource(context)`
- `endSession(context)`

首轮不直接暴露：

- `XRSession`
- `XRReferenceSpace`
- `XRHitTestSource`
- raw input source object

### 10.3 首轮验收

- XR API unavailable 时保持现有 unsupported diagnostics
- optional capability 失败时可 degraded，required capability 失败时中断
- stop / failure rollback 释放 runtime binding
- 测试覆盖 api unavailable / optional degraded / required failure / cleanup

## 11. F6 Examples 与 Automation

### 11.1 目标

把阶段 E 的 playground dogfood artifact catalog，升级成阶段 F 真实 provider 的 examples 与自动化回归入口。

第一轮目标：

- 为每个 provider 首轮闭环补 example
- dogfood report 标记 provider mode
- artifact catalog 增加 provider-specific report
- 自动化回归能跑 provider fallback / unsupported / cleanup 路径

### 11.2 首轮验收

- playground 能区分 mock/stub provider 与真实 provider
- report 中可读 provider id / mode / status
- 每个 provider 有一条 recommended smoke workflow
- build 与 core tests 持续通过

## 12. 统一开发约束

阶段 F 所有实现必须继续遵守：

- facade-only
- provider 不直接泄漏底层 runtime object
- 所有 provider 能力必须有 feature gate / capability guard
- unsupported / degraded / failure 必须进入 diagnostics
- 所有 provider lifecycle 必须有 rollback
- provider state 不作为业务唯一真值反向驱动 manager
- manager 仍然是业务语义 owner，provider 只是 runtime adapter
- 新 provider 必须有 manager-level 测试
- playground 只消费 facade，不直接 import provider internals

## 13. 阶段 F 验收口径

阶段 F 不要求所有 provider 都做到生产完整能力。

阶段 F 可分级验收：

### F-alpha

- 至少一个 provider 主线完成真实 adapter contract
- provider 能被 manager lifecycle 驱动
- 有 failure rollback 和 diagnostics
- core tests 通过

### F-beta

- Physics / Compute 至少各完成一条最小真实 provider path
- playground dogfood 能展示 provider mode
- examples / report 能沉淀真实 provider 运行结果

### F-complete

- Physics / Compute / TSL / WebGPU PostFX / XR 都具备首轮 provider adapter
- 每条 provider 都有 unsupported / degraded / rollback 测试
- playground artifact catalog 覆盖 provider reports
- 文档说明 provider extension path

## 14. 推荐第一笔任务

建议阶段 F 第一笔任务为：

> `PhysicsProvider` contract scaffold

最小范围：

1. 新增 physics provider 类型定义
2. 让 `PhysicsBackendDefinition` 可选挂载 provider
3. `PhysicsManager.startWorld()` 调用 provider world/body 创建
4. `PhysicsManager.stepWorld()` 调用 provider step
5. `PhysicsManager.stopWorld()` / `dispose()` 释放 provider runtime
6. 补 provider success / failure rollback 测试

这一笔任务不要求引入外部物理库。可以先用 internal test provider 完成 contract 验证，再决定接 Rapier / Cannon / Ammo 中的哪一个。

## 15. 阶段 F 当前结论

阶段 F 已正式定义为下一阶段。

当前推荐口径：

- 阶段 E：收口
- 阶段 F：启动
- 下一步：从 `PhysicsProvider` contract scaffold 开始，建立第一条真实 provider adapter 路径

## 16. 2026-05-13 PhysicsProvider Contract Scaffold Update

- `PhysicsProvider` 首轮 contract scaffold 已落地：
  - 新增 `PhysicsProvider`
  - 新增 `PhysicsProviderWorldContext`
  - 新增 `PhysicsProviderBodyContext`
  - 新增 `PhysicsProviderStepContext`
  - `PhysicsBackendDefinition` 现在可以可选挂载 `provider`
- `PhysicsManager` 当前已接入 provider lifecycle：
  - `startWorld()` 在 backend acquire 与 body coordination 后创建 provider world / body，并同步 body runtime snapshot
  - `stepWorld()` 会先同步 provider body，再调用 provider step
  - `stopWorld()` / `dispose()` 会释放 provider body / world，再执行既有 decoordinate / backend release
  - provider start 失败会回滚 provider runtime、body coordination 与 backend claim
- 当前仍坚持：
  - provider 不暴露底层 physics world / body 实例给业务侧
  - `CerebroEngine` facade 无新增平铺 API
  - provider 只作为 backend runtime adapter，由 manager 持有业务语义与 diagnostics
- 本轮已补定向测试：
  - provider world / body lifecycle 会随 start / step / stop 被驱动
  - provider body creation 失败会释放 provider runtime、执行 decoordinate、释放 backend claim
- 当前下一步建议：
  - 继续沿 F1 补 provider step failure rollback / dispose cleanup 边界
  - 或开始设计第一个真实 physics provider adapter 的依赖选择与最小实现范围

## 17. 2026-05-13 PhysicsProvider Step / Dispose Boundary Update

- `PhysicsProvider` 首轮边界继续补齐：
  - provider step 失败会被 `PhysicsManager.stepWorld()` 包装为结构化 `WORLD_STEP_FAILED`
  - provider step 失败后 world 仍保持 active，便于业务侧显式 stop / cleanup
  - active world 执行 `dispose()` 时会释放 provider body / world
  - active world 执行 `dispose()` 时仍会执行 body `decoordinate` 与 backend `release`
- 本轮意义是：
  - Physics provider scaffold 不只是 start / stop happy path，已经覆盖 step failure 与 active dispose cleanup
  - provider 仍然只作为 runtime adapter，不改变 `PhysicsManager` 对 world/body 状态的 ownership
- 本轮已补定向测试：
  - provider step failure 会记录 `WORLD_STEP_FAILED`，并保留 active world 供后续 stop 清理
  - dispose active world 会调用 provider `disposeBody / destroyWorld`，并释放 coordination/backend claim
- 当前下一步建议：
  - 评估真实 physics provider adapter 依赖选择，优先 Rapier
  - 若暂不引入外部依赖，可先补一个 internal noop/test provider example，用于 playground dogfood 展示 provider mode

## 18. 2026-05-13 PhysicsProvider Playground Dogfood Update

- `PhysicsBackendSnapshot` 已新增 `providerAttached`，用于稳定暴露 backend 是否挂载 provider adapter。
- `PhysicsManager.state.backends[]` 现在可以被 playground / report / automation 消费 provider 接入状态，但仍不暴露底层 physics runtime 实例。
- `apps/playground` 的 Phase E/F dogfood physics backend 已挂载 internal noop `PhysicsProvider`，用于验证 provider lifecycle 与消费层 provider mode 展示。
- `formatPhaseEDogfoodPhysicsLabel()` 已增加 `provider:adapter / provider:none` 摘要。
- 当前意义是：
  - F1 不只完成 manager contract scaffold，也开始把 provider mode 接到真实消费层；
  - noop provider 只用于 dogfood 与 smoke path，不等同于真实第三方物理引擎 adapter；
  - 下一步仍建议评估 Rapier 作为首个真实 physics provider adapter。

## 19. 2026-05-13 Physics Body Shape Contract Update

- `PhysicsBodyDefinition` 新增可选 `shape` metadata，用于描述 provider 可消费的 collider 语义。
- 首轮支持三类稳定 shape：
  - `box`：要求 `size` 为三个有限正数
  - `sphere`：要求 `radius` 为有限正数
  - `capsule`：要求 `radius / height` 均为有限正数
- `PhysicsBodySnapshot`、`PhysicsBodyRuntimeBindingSnapshot` 与 `PhysicsBodyRuntimeBindingContext` 均会暴露 normalized `shape`。
- `PhysicsManager` 在 world start / step / stop 的 runtime binding resolution 中校验 shape metadata；非法 shape 会以 `C3D-PHYSICS-011 / BODY_BINDING_FAILED` 失败。
- playground physics dogfood sample body 已声明 `box` shape，noop provider path 现在可以消费最小 collider metadata。
- 当前意义是：
  - F1 已从“provider lifecycle scaffold”继续推进到“provider adapter 可映射的 body collider contract”；
  - 仍不暴露底层 rigid body / collider 实例；
  - 后续 Rapier adapter 可直接把 `box/sphere/capsule` 映射为对应 collider descriptor。

## 20. 2026-05-13 Physics Provider Step Write-back Update

- `PhysicsProvider.step()` 现在可以可选返回 `PhysicsProviderStepResult`。
- `PhysicsProviderStepResult.bodyTransforms[]` 用于表达 provider 模拟后需要写回 scene object 的 body transform。
- `PhysicsManager.stepWorld()` 当前流程为：
  1. 从 scene object 刷新 body runtime snapshot
  2. 调用 provider `syncBodyFromObject()`
  3. 调用 provider `step()`
  4. 校验 provider 返回的 body transform
  5. 由 manager 写回 scene object
  6. 再次刷新 runtime snapshot 后调用 world `step()`
- provider 返回非法 body id、重复 body transform update、非法 transform 时，会通过结构化 `BODY_BINDING_FAILED` 暴露。
- 当前意义是：
  - provider 已具备从“读取 scene object”到“模拟后回写 scene object”的最小闭环；
  - write-back 仍由 manager 执行，provider 不直接持有或暴露底层 scene/runtime object；
  - 后续真实 Rapier adapter 可以把模拟后的 translation / rotation / scale 转成 `bodyTransforms` 返回。

## 21. 2026-05-13 Physics World Simulation Contract Update

- `PhysicsWorldDefinition` 新增可选 `simulation` metadata。
- 首轮 simulation contract 包含：
  - `gravity`：三元有限数向量，默认 `[0, -9.81, 0]`
  - `fixedTimeStepSeconds`：可选有限正数
  - `maxSubSteps`：可选正整数
- `PhysicsWorldSnapshot`、world start / step / stop context、provider world / step context 均会暴露 normalized simulation snapshot。
- `PhysicsManager` 会在 start / step / stop 前校验 simulation metadata，非法配置以 `C3D-PHYSICS-010 / WORLD_BINDING_FAILED` 失败。
- playground physics dogfood world 已声明默认 gravity、`1/60` fixed timestep 与 `2` 个 substep。
- 当前意义是：
  - provider adapter 已能稳定读取 world-level simulation policy；
  - 后续 Rapier / Cannon adapter 不需要通过私有配置读取 gravity / timestep；
  - manager 仍是 simulation policy 的语义 owner。

## 22. 2026-05-13 Rapier Physics Provider Alpha Update

- `@cerebro3d/core` 已新增 `@dimforge/rapier3d-compat` 依赖。
- 新增 `createRapierPhysicsProvider()`：
  - 初始化 Rapier WASM runtime
  - 根据 `PhysicsWorldSimulationSnapshot.gravity` 创建 Rapier `World`
  - 映射 `fixedTimeStepSeconds / maxSubSteps`
  - 映射 body type：`dynamic / static / kinematic`
  - 映射 shape：`box -> cuboid`、`sphere -> ball`、`capsule -> capsule`
  - step 后从 Rapier rigid body 读取 transform，并通过 `bodyTransforms` 交回 `PhysicsManager` 写回 scene object
- playground dogfood physics backend 已从 noop/basic provider 切到 Rapier provider。
- 新增 Rapier smoke test：dynamic body 在 gravity 下 step 后，manager state 中的 body y 坐标会下降。
- 当前边界：
  - 已完成真实 provider alpha path
  - 尚未覆盖 contact event、collision filtering、sleep/activation、debug draw
  - provider 仍不暴露 Rapier `World / RigidBody / Collider` 给业务侧

## 23. 2026-05-13 Physics Collider Material Contract Update

- `PhysicsBodyDefinition` 新增可选 `material` metadata。
- 首轮 collider material contract 包含：
  - `friction`：可选有限非负数
  - `restitution`：可选 `0..1` 有限数
  - `density`：可选有限正数
- `PhysicsBodySnapshot`、`PhysicsBodyRuntimeBindingSnapshot`、`PhysicsBodyRuntimeBindingContext` 均会暴露 normalized material snapshot。
- `PhysicsManager` 会在 runtime binding resolution 中校验 material metadata；非法 material 以 `C3D-PHYSICS-011 / BODY_BINDING_FAILED` 失败。
- `createRapierPhysicsProvider()` 已将 material 映射到 Rapier collider descriptor：
  - `setFriction`
  - `setRestitution`
  - `setDensity`
- playground physics dogfood body 已声明 friction / restitution / density。
- 当前意义是：
  - Rapier provider alpha 不再只有几何 collider，已经开始消费最小 physics material；
  - 仍未暴露 Rapier collider 实例；
  - 下一步可继续补 collision filtering / groups 或 contact event report。

## 24. 2026-05-13 Physics Collision Filter Contract Update

- `PhysicsBodyDefinition` 新增可选 `filter` metadata。
- 首轮 collision filter contract 包含：
  - `collisionMemberships`
  - `collisionFilters`
  - `solverMemberships`
  - `solverFilters`
- 每个 group list 提供时必须是非空数组，元素必须是唯一的 `0..15` 整数。
- `PhysicsBodySnapshot`、`PhysicsBodyRuntimeBindingSnapshot`、`PhysicsBodyRuntimeBindingContext` 均会暴露 normalized filter snapshot。
- `PhysicsManager` 会在 runtime binding resolution 中校验 filter metadata；非法 filter 以 `C3D-PHYSICS-011 / BODY_BINDING_FAILED` 失败。
- `createRapierPhysicsProvider()` 已将 filter 映射到 Rapier collider descriptor：
  - `setCollisionGroups`
  - `setSolverGroups`
- playground physics dogfood body 已声明 collision / solver group 0。
- 当前意义是：
  - F1 Rapier alpha 已覆盖 simulation、shape、material、collision filtering 与 step write-back；
  - manager 仍是 filter contract 的语义 owner，provider 只负责 adapter 映射；
  - 后续可继续补 contact event report、sleep/activation 或 debug draw。

## 25. 2026-05-13 Compute Provider Contract Scaffold Update

- `ComputeTaskDefinition` 新增可选 `provider`。
- 新增 `ComputeProvider` contract：
  - `createResource(context)`
  - `destroyResource(context)`
  - `createRuntimeView(context)`
  - `disposeRuntimeView(context)`
  - `dispatchTask(context)`
- 新增 provider context 类型：
  - `ComputeProviderResourceContext`
  - `ComputeProviderRuntimeViewContext`
  - `ComputeProviderDispatchContext`
- `ComputeManager.runTask()` 当前 provider 流程为：
  1. resolve resource / runtime bindings
  2. acquire resource claims
  3. coordinate runtime bindings
  4. provider `createResource`
  5. provider `createRuntimeView`
  6. provider `dispatchTask`
  7. task `run`
  8. provider dispose runtime view / destroy resource
  9. decoordinate runtime bindings
  10. release resource claims
- provider runtime creation 失败时会释放已创建 runtime view / resource，并继续回滚 runtime coordination 与 resource claims。
- 当前边界：
  - 已完成 F2 首轮 provider adapter 插槽；
  - provider 仍只消费稳定 snapshot/context，不暴露 `GPUBuffer / GPUTexture / GPUCommandEncoder / GPUComputePipeline`；
  - 还未接真实 WebGPU compute implementation。

## 26. 2026-05-13 Compute Provider Diagnostics / Dispatch Failure Update

- `ComputeTaskSnapshot` 新增 `providerAttached`，用于稳定暴露 task 是否挂载 provider adapter。
- provider dispatch 失败时，`ComputeManager.runTask()` 会：
  - 保留结构化 `C3D-COMPUTE-001 / TASK_FAILED` 错误路径
  - 倒序调用已创建 runtime view 的 `disposeRuntimeView`
  - 倒序调用已创建 resource 的 `destroyResource`
  - 继续执行既有 runtime decoordinate 与 resource release
- 新增测试覆盖 dispatch failure cleanup，确保业务侧 `run` 不会在 provider dispatch 失败后继续执行。
- 当前意义是：
  - F2 scaffold 不只覆盖 create view 失败，也覆盖 dispatch 阶段失败；
  - 状态层已能显示 provider adapter 是否接入；
  - 下一步可以继续接最小 WebGPU compute provider 原型。

## 27. 2026-05-13 Basic Compute Provider Dogfood Update

- 新增 `createBasicComputeProvider()`。
- basic provider 是无 GPU 依赖的轻量 adapter：
  - 记录 provider resource lifecycle
  - 记录 runtime view lifecycle
  - 支持可选 `dispatch(context)` hook
  - 不暴露 `GPUBuffer / GPUTexture / GPUCommandEncoder / GPUComputePipeline`
- `@cerebro3d/core` 已导出：
  - `createBasicComputeProvider`
  - `BasicComputeProviderOptions`
- playground compute dogfood task 已挂载 basic compute provider，F2 provider path 现在会被示例直接消费。
- 新增测试覆盖 compute task 通过 basic provider dispatch。
- 当前意义是：
  - F2 不再只有 contract scaffold，已经有第一个可 dogfood 的 provider adapter；
  - 该 provider 不等同于真实 WebGPU compute implementation；
  - 下一步可开始接真实 WebGPU resource / dispatch adapter。

## 28. 2026-05-13 WebGPU Compute Provider Prototype Update

- 新增 `createWebGPUComputeProvider()`。
- 当前原型通过 provider options 注入 device，不从业务 facade 暴露 WebGPU 原生对象。
- 已支持首轮 resource descriptor 映射：
  - `storage-buffer` -> `device.createBuffer({ label, size, usage })`
  - `storage-texture` -> `device.createTexture({ label, size, format, usage })`
- provider runtime 会把 runtime binding view 关联到已创建的 resource handle。
- `dispatchTask` 会调用可选 `dispatch(context, runtime)` hook，hook 可访问 provider 内部 resource/runtime view handles。
- task 完成或失败清理时会调用 buffer/texture `destroy()`。
- 当前边界：
  - 仍未创建 `GPUComputePipeline / GPUBindGroup / GPUCommandEncoder`
  - 真实 shader/pipeline/dispatch layout 仍需下一轮 contract
  - manager 与业务 facade 仍只消费稳定 snapshot/context

## 29. 2026-05-13 Compute Dispatch / Pipeline Contract Update

- `ComputeTaskDefinition` 新增可选 `dispatch` metadata。
- 首轮 dispatch contract 包含：
  - `shaderCode`：非空 WGSL/source 字符串
  - `entryPoint`：可选非空字符串，默认 `main`
  - `workgroups`：可选三元正整数，默认 `[1, 1, 1]`
  - `label`：可选调试标签
- `ComputeTaskSnapshot`、`ComputeTaskRunContext`、`ComputeProviderDispatchContext` 均会暴露 normalized dispatch snapshot。
- `ComputeManager.runTask()` 会在 resource acquire 前校验 dispatch metadata；非法 dispatch 以 `C3D-COMPUTE-006 / TASK_BINDING_FAILED` 失败。
- `createWebGPUComputeProvider()` 已支持：
  - `device.createShaderModule({ label, code })`
  - `device.createComputePipeline({ label, compute: { module, entryPoint } })`
  - 将 `shaderModule / pipeline / dispatch` 放入 provider dispatch runtime context
- 当前边界：
  - 仍未自动创建 bind group / bind group layout
  - 仍未持有或提交 `GPUCommandEncoder`
  - workgroups 已进入 contract，但实际 `dispatchWorkgroups` 仍由下一层 dispatch hook 或后续 provider 实现承接

## 30. 2026-05-13 Compute Bind Group Contract Update

- `ComputeTaskDispatchDefinition.bindings` 新增首轮 bind group metadata。
- 每个 dispatch binding 包含：
  - `runtimeBindingId`：指向 task 内部 runtime binding
  - `group`：可选 bind group index，默认 `0`
  - `binding`：shader binding slot，非负整数
  - `visibility`：可选正整数，provider 默认 compute visibility
- `ComputeManager` 会校验：
  - dispatch binding 必须指向已解析 runtime binding
  - `runtimeBindingId` 不可重复
  - `group` 必须为非负整数
  - 同一 group 内 shader binding slot 不可重复
  - visibility 提供时必须为正整数
- `ComputeTaskDispatchSnapshot.bindings` 会暴露 normalized binding layout。
- `createWebGPUComputeProvider()` 已支持首轮映射：
  - buffer range -> bind group layout `buffer: { type }`
  - texture region -> bind group layout `storageTexture: { access, format }`
  - buffer range -> bind group entry `{ buffer, offset, size }`
  - texture region -> bind group entry 优先使用 `texture.createView(descriptor)` 生成的 texture view，旧 handle 无 `createView` 时回退到 texture handle
- provider dispatch runtime context 新增：
  - `bindGroupLayout`
  - `bindGroup`
  - `bindGroups`
- 当前边界：
  - 仍未自动提交 command encoder/pass encoder
  - bind group 已能被外部 dispatch hook 消费

## 31. 2026-05-13 Compute Command Encoder Dispatch Update

- `createWebGPUComputeProvider()` 新增可选 `autoDispatch`。
- 当 `autoDispatch: true` 且 device 暴露 command 能力时，provider 会自动执行：
  - `createCommandEncoder`
  - `beginComputePass`
  - `setPipeline`
  - `setBindGroup(0, bindGroup)`（存在 bind group 时）
  - `dispatchWorkgroups(x, y, z)`
  - `end`
  - `finish`
  - `queue.submit([commandBuffer])`
- provider dispatch runtime context 新增：
  - `commandEncoder`
  - `computePass`
  - `commandBuffer`
- 外部 `dispatch(context, runtime)` hook 仍会被调用，可观察 auto-dispatch 后的 command runtime。
- 当前边界：
  - command path 仍是 provider options 控制，不从业务 facade 暴露原生 WebGPU 对象
  - 还未覆盖多 pass / command reuse / async GPU error reporting

## 32. 2026-05-13 Compute Texture View Contract Update

- `WebGPUComputeTexture` 新增可选 `createView(descriptor)`。
- 新增 `WebGPUComputeTextureViewDescriptor` 与 `WebGPUComputeTextureView` 类型，并从 core index 公开导出。
- `WebGPUComputeProviderRuntimeView` 新增 `textureView` 字段，用于保存 provider 为 `texture-region` 创建的 view。
- WebGPU provider 创建 `texture-region` runtime view 时会生成首轮 texture view descriptor：
  - `label` 使用 runtime binding id
  - `format` 使用 resolved runtime binding format
  - `dimension` 默认 `2d`，第三维大于 1 时使用 `2d-array`
  - `baseMipLevel / mipLevelCount` 固定为首层 mip
  - `baseArrayLayer / arrayLayerCount` 从 region 的第三维 origin/size 派生
- bind group entry 对 texture region 会优先使用 texture view；当外部传入的 texture handle 没有 `createView` 时保留回退路径。
- 当前边界：
  - texture view descriptor 仍来自现有 runtime binding metadata，尚未暴露独立 view dimension / mip authoring 字段
  - storage texture layout 仍只覆盖最小 `access / format` contract

## 33. 2026-05-13 Compute Multi Bind Group Update

- `ComputeTaskDispatchBindingDefinition` 新增可选 `group`，默认 `0`。
- `ComputeTaskDispatchBindingSnapshot` 会暴露 normalized `group`。
- `ComputeManager` dispatch binding 校验更新：
  - `group` 必须是非负整数
  - duplicated shader binding slot 从全局唯一调整为同一 group 内唯一
  - 不同 group 可以复用相同 shader binding slot
- `createWebGPUComputeProvider()` 会按 `group` 分组创建多个 bind group layout / bind group。
- provider dispatch runtime context 新增 `bindGroups` 数组，每项包含：
  - `group`
  - `layout`
  - `bindGroup`
- 为兼容既有调用，`bindGroupLayout / bindGroup` 仍保留，并指向 group `0` 的 bind group；若没有 group `0`，则指向首个 group。
- `autoDispatch: true` 时会按 group 依次执行 `computePass.setBindGroup(group, bindGroup)`。
- 当前边界：
  - multi-pass / command reuse / async GPU error reporting 仍待下一轮

## 34. 2026-05-13 Compute Pipeline Layout Update

- WebGPU provider device contract 新增可选 `createPipelineLayout(descriptor)`。
- 新增 `WebGPUComputePipelineLayoutDescriptor` 与 `WebGPUComputePipelineLayout` 类型，并从 core index 公开导出。
- `WebGPUComputePipelineDescriptor` 新增可选 `layout` 字段，支持传入 provider 创建的 pipeline layout 或 `'auto'`。
- provider dispatch runtime context 新增 `pipelineLayout`。
- 当 dispatch binding 生成了 bind group layouts 且 device 暴露 `createPipelineLayout` 时，provider 会：
  - 先按 group 创建 bind group layouts / bind groups
  - 再创建 pipeline layout `{ label, bindGroupLayouts }`
  - 最后把 `layout: pipelineLayout` 写入 `createComputePipeline` descriptor
- 当 device 未暴露 `createPipelineLayout` 时，provider 保持旧路径，不向 pipeline descriptor 写入 layout，用于兼容轻量 mock 或自定义 adapter。
- 当前边界：
  - 还未暴露业务层 pipeline layout authoring surface
  - multi-pass / command reuse / async GPU error reporting 仍待下一轮

## 35. 2026-05-13 Compute Queue Completion Update

- WebGPU provider options 新增 `awaitSubmittedWorkDone`。
- `WebGPUComputeQueue` 新增可选 `onSubmittedWorkDone(): Promise<void>`。
- provider dispatch runtime context 新增 `submittedWorkDone`。
- 当 `autoDispatch: true` 且 queue 暴露 `onSubmittedWorkDone` 时，provider 会在 `queue.submit([commandBuffer])` 后保存 completion promise。
- 当 `awaitSubmittedWorkDone: true` 时，provider 会等待该 completion promise 后再继续外部 `dispatch(context, runtime)` hook 与 task `run`。
- 默认 `awaitSubmittedWorkDone` 不开启，保持旧的 fire-and-observe 行为；外部 hook 仍可从 runtime context 观察 `submittedWorkDone`。
- 当前边界：
  - 仍未封装 `pushErrorScope / popErrorScope`
  - GPU validation / out-of-memory error reporting 仍待下一轮

## 36. 2026-05-13 TSL Provider Contract Scaffold Update

- `TSLGraphDefinition` 新增可选 `provider`。
- `TSLGraphSnapshot` 新增 `providerAttached`。
- 新增 `TSLProvider` contract：
  - `compileGraph(context)`
  - `createMaterialOverride(context)`
  - `applyGraphToObject(context)`
  - `disposeGraph(context)`
- 新增 provider context 类型：
  - `TSLProviderGraphContext`
  - `TSLProviderMaterialOverrideContext`
  - `TSLProviderApplyContext`
  - `TSLProviderDisposeContext`
- `TSLManager.activateGraph()` 首轮 provider lifecycle：
  1. resolve material / runtime bindings
  2. coordinate runtime bindings
  3. provider `compileGraph`
  4. provider `createMaterialOverride`
  5. graph `activate`
  6. manager apply scoped material bindings
  7. provider `applyGraphToObject`
- `deactivateGraph()` / `dispose()` 会调用 provider `disposeGraph`，再执行既有 material clear / runtime decoordinate / owner release。
- activation 失败时会尝试 provider `disposeGraph`，并回滚材质绑定与 owner claim。
- 当前边界：
  - 还未接真实 Three.js TSL / node material adapter
  - provider context 仍只暴露稳定 material/runtime binding snapshot

## 37. 2026-05-13 Basic TSL Provider Update

- 新增 `createBasicTSLProvider()`，作为 F3 首个 dogfood provider adapter。
- 新增公开类型：
  - `BasicTSLProvider`
  - `BasicTSLProviderOptions`
  - `BasicTSLProviderSnapshot`
  - `BasicTSLProviderGraphSnapshot`
- Basic provider 会保存 active graph runtime snapshot：
  - `graphId / graphLabel / activation`
  - cloned `materialBindings`
  - cloned `runtimeBindings`
  - `materialOverrideCount`
  - `appliedObjectIds`
- Basic provider 支持透传 hooks：
  - `compileGraph`
  - `createMaterialOverride`
  - `applyGraphToObject`
  - `disposeGraph`
- `disposeGraph` 后会移除对应 graph runtime，`getSnapshot()` 可用于测试和 playground dogfood 观察。
- 当前边界：
  - Basic provider 不生成真实 node material
  - 仍只作为 snapshot-aware adapter，不持有 Three.js/TSL 底层对象

## 38. 2026-05-13 TSL Provider Cleanup Diagnostics Update

- `TSL_ERROR_CODES` 新增 `PROVIDER_CLEANUP_FAILED / C3D-TSL-007`。
- provider `disposeGraph` 现在通过 cleanup fallback 路径执行。
- activation 失败时：
  - provider `disposeGraph` 失败会记录 `PROVIDER_CLEANUP_FAILED`
  - 原始 activation/apply 失败仍以 `GRAPH_ACTIVATION_FAILED` 抛出
  - material clear / owner release / runtime rollback 继续执行
- deactivate / dispose active graph 时：
  - provider `disposeGraph` 失败会记录 `PROVIDER_CLEANUP_FAILED`
  - manager 仍继续清理 material override、runtime coordination 与 owner claim
- 新增测试覆盖：
  - provider apply 失败 + provider dispose 失败时保留原始 activation error
  - deactivate 期间 provider dispose 失败时仍恢复材质并回到 idle 状态
- 当前边界：
  - 还未接真实 Three.js TSL / node material adapter
  - provider cleanup failure 目前作为 diagnostics error 记录，不改变 deactivate 返回值

## 39. 2026-05-14 WebGPU PostFX Provider Contract Scaffold Update

- `WebGPUPostFXEffectDefinition` 新增可选 `provider`。
- `WebGPUPostFXEffectSnapshot` 新增 `providerAttached`，用于稳定暴露 effect 是否挂载 provider adapter。
- 新增 `WebGPUPostFXProvider` contract：
  - `createPipeline(context)`
  - `acquirePipeline(context)`
  - `applyEffect(context)`
  - `releasePipeline(context)`
  - `disposePipeline(context)`
- 新增 provider context 类型：
  - `WebGPUPostFXProviderPipelineContext`
  - `WebGPUPostFXProviderEffectContext`
- `WebGPUPostFXManager.enableEffect()` 首轮 provider lifecycle：
  1. resolve pipeline / post-processing bindings
  2. acquire manager-owned pipeline claims
  3. coordinate post-processing bindings
  4. provider `createPipeline / acquirePipeline`
  5. effect `enable`
  6. provider `applyEffect`
- `disableEffect()` / `dispose()` 会通过 cleanup fallback 调用 provider `releasePipeline / disposePipeline`，再执行既有 post-processing decoordinate 与 pipeline release。
- enable 失败时会回滚 provider runtime、post-processing coordination 与 manager pipeline claim。
- `WEBGPU_POSTFX_ERROR_CODES` 新增 `PROVIDER_CLEANUP_FAILED / C3D-WGPU-PFX-010`，provider cleanup failure 会记录 diagnostics，但不会替换原始 enable error。
- 新增 `createBasicWebGPUPostFXProvider()` dogfood adapter：
  - 保存 active effect runtime snapshot
  - 记录 pipeline acquire / release 状态
  - 支持透传 provider lifecycle hooks
- 当前边界：
  - 还未接真实 WebGPU render graph / pass / renderer adapter
  - provider context 仍只暴露稳定 pipeline 与 post-processing binding snapshot
  - 原生 WebGPU command encoder / pass instance 不对业务 facade 暴露

## 40. 2026-05-14 WebGPU PostFX Provider Playground Dogfood Update

- `apps/playground` 的 Phase E/F dogfood WebGPU PostFX effect 已挂载 `createBasicWebGPUPostFXProvider()`。
- `formatPhaseEDogfoodPostFXLabel()` 已增加 `provider:adapter / provider:none` 摘要。
- 现有 dogfood report 会通过 runtime label 间接暴露 PostFX provider mode，不新增独立业务 facade。
- 当前意义是：
  - F4 provider scaffold 已从 core manager lifecycle 推进到 playground 消费层；
  - Basic provider 只作为 snapshot-aware dogfood adapter，不等同于真实 WebGPU pass/render graph implementation；
  - 下一步可继续设计真实 PostFX provider 的 pipeline/pass descriptor。

## 41. 2026-05-14 WebGPU PostFX Provider Descriptor Update

- `WebGPUPostFXPipelineDefinition` 新增可选 `providerDescriptor`。
- 首轮 provider descriptor 支持：
  - `label`
  - `shaderCode`
  - `entryPoint`
  - `workgroups`
  - `colorFormat`
  - `depthFormat`
  - `blendMode`
- 新增公开类型：
  - `WebGPUPostFXPipelineProviderDescriptorDefinition`
  - `WebGPUPostFXPipelineProviderDescriptorSnapshot`
  - `WebGPUPostFXPipelineBlendMode`
- `WebGPUPostFXPipelineSnapshot` 与 `WebGPUPostFXEffectPipelineBindingSnapshot` 会暴露 normalized `providerDescriptor`。
- `WebGPUPostFXProviderPipelineContext.pipeline.providerDescriptor` 现在可被 Basic provider 与后续真实 provider adapter 消费。
- `createBasicWebGPUPostFXProvider()` 会 clone provider descriptor，避免 runtime snapshot 与 manager state 共享可变数组引用。
- playground dogfood PostFX pipeline 已声明最小 render pass descriptor。
- 当前意义是：
  - F4 从“provider lifecycle 插槽”继续推进到“provider 可消费的 pipeline/pass descriptor contract”；
  - 真实 WebGPU render graph / pass adapter 后续可以基于 descriptor 做映射；
  - descriptor 仍保持 snapshot-only，不暴露原生命令编码器、pass instance 或 renderer internals。

## 42. 2026-05-14 WebGPU PostFX Provider Descriptor Validation Update

- `WEBGPU_POSTFX_ERROR_CODES` 新增 `PIPELINE_DESCRIPTOR_FAILED / C3D-WGPU-PFX-011`。
- `WebGPUPostFXManager.enableEffect()` 会在 pipeline acquire 前校验 provider descriptor。
- 首轮校验覆盖：
  - `blendMode` 必须是 `replace / alpha / additive`
  - `workgroups` 必须是三元正整数
  - render pipeline 不允许声明 compute `workgroups`
  - `entryPoint` 不能在没有 `shaderCode` 时单独声明
  - compute pipeline 声明 `shaderCode` 时必须具备 `entryPoint / workgroups`
- 非法 descriptor 会以结构化 `PIPELINE_DESCRIPTOR_FAILED` 失败，并且不会调用 pipeline acquire 或 provider runtime lifecycle。
- 新增测试覆盖 invalid blend mode、render pipeline workgroups、entryPoint without shader code。
- 当前意义是：
  - F4 provider descriptor 不再只是透传 metadata，已经具备首轮真实 adapter 前置防线；
  - 后续真实 WebGPU pass/render graph adapter 可以假设 descriptor 已经过 manager 级最小语义校验。

## 43. 2026-05-14 WebGPU PostFX Provider Prototype Update

- 新增 `createWebGPUPostFXProvider()`。
- provider 通过 options 注入 device，不从业务 facade 暴露 WebGPU 原生对象。
- 新增 WebGPU PostFX provider device / runtime 类型：
  - `WebGPUPostFXProviderDevice`
  - `WebGPUPostFXShaderModuleDescriptor`
  - `WebGPUPostFXComputePipelineDescriptor`
  - `WebGPUPostFXRenderPipelineDescriptor`
  - `WebGPUPostFXProviderPipelineRuntime`
  - `WebGPUPostFXProviderEffectRuntime`
- 当前 prototype 支持：
  - shader-backed descriptor -> `device.createShaderModule`
  - compute pipeline -> `device.createComputePipeline`
  - render pipeline -> `device.createRenderPipeline`
  - render color target format / blend mode / depth format descriptor 映射
  - provider lifecycle hooks 观察 pipeline runtime
- 当前边界：
  - 还未自动创建 render pass / command encoder / render graph node
  - render pipeline descriptor 仍是 provider adapter 级最小形态，不代表完整 WebGPU pipeline authoring surface
  - runtime handles 仍只在 provider 内部与 hook 中可见，不进入 facade / manager snapshot

## 44. 2026-05-14 WebGPU PostFX Command Path Update

- `createWebGPUPostFXProvider()` 新增可选 command path：
  - `autoDispatch`
  - `autoRender`
  - `awaitSubmittedWorkDone`
  - `renderPassDescriptor(context, runtime)`
  - `renderVertexCount`
  - `renderInstanceCount`
- provider device contract 新增：
  - `createCommandEncoder`
  - `queue.submit`
  - 可选 `queue.onSubmittedWorkDone`
- 新增 command runtime 类型：
  - `WebGPUPostFXCommandEncoder`
  - `WebGPUPostFXComputePassEncoder`
  - `WebGPUPostFXRenderPassEncoder`
  - `WebGPUPostFXCommandBuffer`
  - `WebGPUPostFXQueue`
  - `WebGPUPostFXRenderPassDescriptor`
- `autoDispatch: true` 时 provider 会执行：
  - `createCommandEncoder`
  - `beginComputePass`
  - `setPipeline`
  - `dispatchWorkgroups`
  - `end`
  - `finish`
  - `queue.submit`
- `autoRender: true` 时 provider 会执行：
  - `createCommandEncoder`
  - `beginRenderPass`
  - `setPipeline`
  - `draw`
  - `end`
  - `finish`
  - `queue.submit`
- 当前边界：
  - render pass attachment 由 provider options 的 `renderPassDescriptor()` 提供，仍不进入业务 facade；
  - command handles 只在 provider runtime/hook 中可观察；
  - 还未封装多 render pass、render graph node reuse、GPU error scope。

## 45. 2026-05-14 WebGPU PostFX GPU Error Scope Update

- `createWebGPUPostFXProvider()` 新增可选 GPU error scope：
  - `errorScope`
  - `awaitErrorScope`
- provider device contract 新增：
  - `pushErrorScope(filter)`
  - `popErrorScope()`
- provider pipeline runtime 新增：
  - `gpuErrorScope`
  - `gpuError`
- 默认不启用 error scope，保持旧 command submission 行为。
- 当 `errorScope` 开启且 `awaitErrorScope` 未开启时：
  - provider 会 push/pop GPU error scope；
  - error scope promise 会保存在 runtime 中，供 hook 或 adapter 观察；
  - 不阻断当前 effect enable。
- 当 `awaitErrorScope: true` 时：
  - provider 会等待 `popErrorScope()`；
  - 如果返回 GPU error，会抛出 provider error；
  - `WebGPUPostFXManager.enableEffect()` 会沿既有 `EFFECT_ENABLE_FAILED` 路径执行 rollback 与 diagnostics。
- 当前边界：
  - error scope 仍是 provider 内部能力，不进入业务 facade；
  - 还未做多 scope stacking 或按 pipeline stage 自动分类 error scope。

## 46. 2026-05-14 XR Runtime Provider Contract Scaffold Update

- `XRSessionDefinition` 新增可选 `provider`。
- `XRSessionSnapshot` 新增 `providerAttached`。
- 新增 `XRRuntimeProvider` contract：
  - `requestSession(context)`
  - `resolveReferenceSpace(context)`
  - `resolveInputSource(context)`
  - `createHitTestSource(context)`
  - `disposeRuntimeBinding(context)`
  - `endSession(context)`
- 新增 provider context 类型：
  - `XRProviderSessionContext`
  - `XRProviderRuntimeBindingContext`
- `XRManager.startSession()` 首轮 provider lifecycle：
  1. resolve capability / runtime bindings
  2. acquire capabilities
  3. coordinate runtime bindings
  4. provider `requestSession`
  5. provider resolve runtime bindings by kind
  6. session `start`
- `stopSession()` / active `dispose()` 会通过 cleanup fallback 调用 provider `disposeRuntimeBinding / endSession`，再执行既有 runtime decoordinate 与 capability release。
- start 失败时会回滚 provider runtime、runtime coordination 与 capability claims。
- `XR_ERROR_CODES` 新增 `PROVIDER_CLEANUP_FAILED / C3D-XR-011`，provider cleanup failure 会记录 diagnostics，但不覆盖原始 start error。
- 当前边界：
  - 还未接真实浏览器 `navigator.xr.requestSession`
  - provider context 仍只暴露稳定 session/capability/runtime binding snapshot
  - 不向业务 facade 暴露 `XRSession / XRReferenceSpace / XRHitTestSource`

## 47. 2026-05-14 Basic XR Runtime Provider Dogfood Update

- 新增 `createBasicXRRuntimeProvider()`。
- 新增公开类型：
  - `BasicXRRuntimeProvider`
  - `BasicXRRuntimeProviderOptions`
  - `BasicXRRuntimeProviderSnapshot`
  - `BasicXRRuntimeProviderSessionSnapshot`
- Basic provider 会保存 active session runtime snapshot：
  - `sessionId / sessionLabel / mode / startCount`
  - cloned capability bindings
  - cloned runtime bindings
  - resolved runtime binding ids
  - ended flag
- Basic provider 支持透传 hooks：
  - `requestSession`
  - `resolveReferenceSpace`
  - `resolveInputSource`
  - `createHitTestSource`
  - `disposeRuntimeBinding`
  - `endSession`
- playground dogfood XR session 已挂载 Basic XR runtime provider。
- `formatPhaseEDogfoodXRLabel()` 已增加 `provider:adapter / provider:none` 摘要。
- 当前意义是：
  - F5 不只完成 manager contract scaffold，也开始被 playground dogfood 消费；
  - Basic provider 只作为 snapshot-aware adapter，不代表真实 WebXR browser runtime 已完成。

## 48. 2026-05-14 WebXR Runtime Provider Prototype Update

- 新增 `createWebXRRuntimeProvider()`，作为 F5 首个真实浏览器 runtime adapter prototype。
- provider 通过 options 注入 `xr` runtime，不从业务 facade 暴露原生 WebXR 对象。
- 新增公开类型：
  - `WebXRRuntime`
  - `WebXRRuntimeSession`
  - `WebXRRuntimeSessionInit`
  - `WebXRRuntimeReferenceSpace`
  - `WebXRRuntimeInputSource`
  - `WebXRRuntimeHitTestSource`
  - `WebXRRuntimeProviderOptions`
  - `WebXRRuntimeProviderSessionRuntime`
- 当前 prototype 支持：
  - `xr.requestSession(mode, sessionInit)`
  - `session.requestReferenceSpace(type)`
  - 从 `session.inputSources` 按 handedness / targetRayMode / profile 匹配 input source
  - 基于已解析 reference space 创建 `session.requestHitTestSource({ space, entityTypes })`
  - stop / rollback 时取消 hit-test source、释放 runtime binding、结束 WebXR session
- 新增测试覆盖：
  - WebXR prototype request session / reference space / input source / hit-test / cleanup 成功链路
  - hit-test 缺少 resolved reference space 时的 provider rollback
- 当前边界：
  - 真实设备权限、浏览器 secure context、session rendering loop 尚未纳入自动化 smoke；
  - 原生 `XRSession / XRReferenceSpace / XRHitTestSource` 只在 provider runtime 与 hooks 中可见，不进入 manager state 或业务 facade；
  - F5 已达到 alpha 级 provider path，下一步建议补 example / smoke 文档与真实浏览器验证入口。

## 49. 2026-05-14 F6 Provider Alpha Smoke Update

- playground dogfood 已新增 Phase F provider smoke scenario：
  - `provider-smoke-suite`
  - 覆盖 Compute / TSL / WebGPU PostFX / XR / Physics provider attachment signal
  - 在当前 runtime precondition 满足时驱动 provider lifecycle
  - selection / backend / WebXR API 不满足时保留 blocked 语义
- workflow manifest 新增：
  - `provider-alpha-smoke`
  - 主动作：`run-provider-smoke-copy-markdown`
  - 用于一键执行 provider smoke 并导出 markdown handoff/example artifact
- artifact catalog 新增：
  - `provider-alpha-smoke-markdown`
  - `provider-alpha-smoke-json`
  - 分别面向 examples/handoff 与 automation 消费
- dogfood report runtime context 新增 `providers` 字段：
  - `tsl`
  - `compute`
  - `webgpuPostfx`
  - `xr`
  - `physics`
- playground telemetry 新增 provider mode 行，便于手工 smoke 时直接观察 provider adapter / status。
- TSL playground sample graph 已挂载 `createBasicTSLProvider()`，让 F6 smoke 能覆盖 TSL provider attachment。
- 当前边界：
  - provider smoke 仍是 playground 内手工/半自动入口，还不是独立 CI job；
  - WebXR 真实设备权限、secure context、render loop 仍需后续单独 example 文档说明；
  - F6 已启动，下一步建议把 provider smoke report 固化为 automation 入口或补浏览器 smoke guide。

## 50. 2026-05-14 F6 Provider Smoke Guide Update

- 新增 `docs/zh/cerebro3d-phase-f-provider-smoke-guide.md`。
- guide 明确：
  - 当前 provider smoke 的 scenario / workflow / action / artifact id
  - Compute / TSL / WebGPU PostFX / XR / Physics 的覆盖范围
  - `passed / blocked / failed` 判定语义
  - report 中 `runtimeContext.providers` 的自动化读取方式
  - 无 selection 与有 selection 两种推荐手工流程
  - 后续 browser smoke / automation 的推进建议
- 中文文档导航已加入 provider smoke guide。
- 当前意义：
  - F6 不再只有 playground UI 入口，也有可交接的 smoke 使用文档；
  - provider alpha path 的 examples / handoff / automation 消费口径开始稳定。

## 51. 2026-05-14 F6 Provider Smoke Evaluator Update

- 新增 `apps/playground/src/phase-f-provider-smoke.ts`。
- evaluator 当前导出：
  - `PHASE_F_PROVIDER_SMOKE_SCENARIO_ID`
  - `PHASE_F_PROVIDER_SMOKE_WORKFLOW_ID`
  - `PHASE_F_PROVIDER_SMOKE_ALLOWED_BLOCKED_STEP_LABELS`
  - `PHASE_F_PROVIDER_SMOKE_PROVIDER_KEYS`
  - `evaluatePhaseFProviderSmokeReport()`
  - `isAllowedPhaseFProviderSmokeBlockedStep()`
- `evaluatePhaseFProviderSmokeReport(report)` 会输出：
  - 当前 report 是否匹配 provider smoke scenario
  - `passed / blocked / failed / total`
  - unexpected failed steps
  - unexpected blocked steps
  - missing provider keys
  - provider modes
  - `automationReady`
- playground Dogfood Report 区域已新增 `Provider smoke automation signal`，直接展示 evaluator summary。
- 当前意义：
  - F6 provider smoke 不再只靠 UI 文案解释；
  - 后续 browser smoke 或 CI-adjacent 脚本可以直接复用同一套判定逻辑。

## 52. 2026-05-14 F6 Provider Smoke CLI Update

- 新增 `apps/playground/scripts/evaluate-phase-f-provider-smoke.mjs`。
- `apps/playground/package.json` 新增：
  - `smoke:provider-report`
- CLI 支持：
  - 从文件路径读取 provider smoke report JSON
  - 从 stdin 读取 provider smoke report JSON
  - 输出结构化 evaluation JSON
  - `automationReady=false` 时返回非 0 exit code
- 退出码约定：
  - `0`：provider smoke report 可作为自动化通过信号
  - `1`：provider smoke 已运行但存在 unexpected failed / blocked 或 provider key 缺失
  - `2`：provider smoke 未运行或输入无效
- 已用内联 JSON 验证：
  - `6 passed / 4 blocked / 0 failed` 的 provider smoke report 返回 `0`
  - unexpected failed step 返回 `1`
- 当前意义：
  - F6 已从 playground UI / guide / evaluator 继续推进到可接脚本或 CI 的离线判定入口。

## 53. 2026-05-14 F6 Provider Smoke Fixture Update

- 新增 provider smoke fixture reports：
  - `apps/playground/smoke/phase-f-provider-smoke-ready.report.json`
  - `apps/playground/smoke/phase-f-provider-smoke-unexpected-failed.report.json`
- 新增 `apps/playground/scripts/selftest-phase-f-provider-smoke.mjs`。
- `apps/playground/package.json` 新增：
  - `smoke:provider-report:fixture`
  - `smoke:provider-report:selftest`
- selftest 当前直接复用 CLI evaluator 逻辑：
  - ready fixture 必须 `automationReady=true`
  - unexpected failed fixture 必须 `status=failed`
- `apps/playground/README.md` 已加入 Phase F provider smoke 与 CLI/selftest 命令说明。
- 当前意义：
  - F6 的自动化判定入口自身也有可复跑的 fixture 验证；
  - playground README 已能作为开发者直接入口，不必只依赖阶段文档。

## 54. 2026-05-14 F6 Provider Smoke Manifest Update

- 新增 `apps/playground/smoke/phase-f-provider-smoke.manifest.json`。
- manifest 当前提供机器可读 contract：
  - `scenarioId`
  - `workflowId`
  - `artifactIds`
  - `providerKeys`
  - `allowedBlockedStepLabels`
  - `exitCodes`
- CLI evaluator 现在从 manifest 读取 scenario / provider / allowed blocked / exit code 约定。
- CLI evaluation 输出新增 manifest 摘要，便于 automation 确认 contract id / version。
- TS evaluator `phase-f-provider-smoke.ts` 同步导出 `PHASE_F_PROVIDER_SMOKE_MANIFEST`。
- 当前意义：
  - F6 provider smoke 的约定不再只散落在文档和脚本常量里；
  - 后续 browser automation / CI-adjacent job 可以读取 manifest 作为 contract source。

## 55. 2026-05-14 F6 Browser Automation Execution Update

- playground 页面新增受控 browser automation bridge：
  - `window.__CEREBRO3D_PLAYGROUND_AUTOMATION__.getSnapshot()`
  - `window.__CEREBRO3D_PLAYGROUND_AUTOMATION__.runProviderSmoke()`
- bridge 只返回：
  - engine ready 状态
  - status message
  - dogfood report snapshot
  - provider smoke evaluation
- 不暴露底层 GPU/WebXR/physics runtime 实例。
- 新增 `apps/playground/scripts/run-phase-f-provider-browser-smoke.mjs`。
- `apps/playground/package.json` 新增：
  - `smoke:provider-browser`
- browser runner 当前通过 Chrome DevTools Protocol：
  - 启动或连接 Chrome/Edge
  - 打开 playground URL
  - 等待 automation bridge ready
  - 执行 `provider-smoke-suite`
  - 复用 provider smoke evaluator 输出 report/evaluation JSON
- `apps/playground/README.md` 与 provider smoke guide 已补浏览器执行层命令。
- 当前意义：
  - F6 从“导出后离线判定”继续推进到“真实页面执行 + 同一 evaluator 判定”；
  - 后续 CI-adjacent job 可以先以 dev server + CDP runner 形态接入。

## 56. 2026-05-14 F6 Browser Smoke Serve Mode Update

- `apps/playground/scripts/run-phase-f-provider-browser-smoke.mjs` 新增 `--serve` 模式：
  - 临时启动 playground Vite dev server
  - 等待 playground URL ready
  - 执行 CDP browser smoke
  - 结束后清理 dev server
- `apps/playground/package.json` 新增：
  - `smoke:provider-browser:serve`
- browser runner 同时支持 `--output <path>`，可把完整 smoke output 写入 JSON 文件。
- CLI evaluator 现在同时接受裸 dogfood report 与 browser smoke output envelope。
- README 与 provider smoke guide 已补一键命令。
- 当前意义：
  - F6 browser smoke 从“需要外部先启动 dev server”推进到单命令执行；
  - 后续 CI-adjacent job 可以直接复用 `smoke:provider-browser:serve`。

## 57. 2026-05-14 F1 Physics Provider Contact Report Update

- `PhysicsProviderStepResult` 新增 `contacts`。
- contact event 当前包含：
  - `bodyAId`
  - `bodyBId`
  - `phase`: `started / persisted / ended`
- `PhysicsWorldSnapshot` 新增 `recentContacts`：
  - 由 manager 校验 provider contact event
  - 只暴露 body/object/backend/step 等稳定业务语义
  - 不暴露 Rapier world/collider/contact manifold 等底层对象
- `RapierPhysicsProvider` 现在会基于 Rapier contact pairs 输出 contact event：
  - 新 contact pair 标记为 `started`
  - 仍存在的 pair 标记为 `persisted`
  - 消失的 pair 标记为 `ended`
- 新增/更新 physics manager 测试覆盖：
  - provider contact event report
  - invalid contact body rejection
  - Rapier provider contact pair smoke
- 当前意义：
  - F1 Physics provider 从 transform write-back 继续推进到 contact event report；
  - 后续 playground / browser smoke 可以把真实物理接触事件作为 provider 运行信号消费。

## 58. 2026-05-14 F6 Provider Smoke Contact Signal Update

- playground provider smoke 现在会在 physics provider step 后读取 `PhysicsWorldSnapshot.recentContacts`。
- 新增 smoke step：
  - `Physics provider contacts`
- 当前 provider smoke 的 contact step 语义：
  - 有 contact event 时为 `passed`
  - 当前 smoke scene 没有 contact pair 时为 expected `blocked`
- `phase-f-provider-smoke.manifest.json` 与 TS evaluator 已将 `Physics provider contacts` 加入 allowed blocked step。
- 当前意义：
  - F1 新增的 contact report 已被 F6 smoke 消费；
  - 自动化可以看到 contact report 的可用性，同时不强制当前单选 body 场景必须产生接触事件。

## 59. 2026-05-14 F1 Physics Provider Activation Metadata Update

- `PhysicsBodyDefinition` 新增可选 `activation` metadata：
  - `canSleep`
  - `startAsleep`
  - `ccdEnabled`
- manager 现在会校验 activation 字段：
  - 字段必须为 boolean 或 null/undefined
  - 非法字段会以 `BODY_BINDING_FAILED` 阻断 world start
- activation metadata 会透传到：
  - `PhysicsBodySnapshot`
  - `PhysicsBodyRuntimeBindingSnapshot`
  - `PhysicsBodyRuntimeBindingContext`
  - provider body context
- `RapierPhysicsProvider` 现在会在创建 rigid body 时消费 activation：
  - `setCanSleep`
  - `setSleeping`
  - `setCcdEnabled`
  - 创建后按需调用 `sleep / wakeUp / enableCcd`
- 新增测试覆盖：
  - activation metadata snapshot/runtime binding
  - invalid activation metadata rejection
  - Rapier `startAsleep` 行为 smoke
- 当前意义：
  - F1 Physics provider 从 contact event report 继续推进到 body activation/sleep/CCD 语义；
  - 业务 facade 仍只暴露稳定 metadata，不泄露 Rapier rigid body/collider/world 对象。

## 60. 2026-05-14 F1 Physics Provider Debug Lines Update

- `PhysicsProviderStepResult` 新增可选 `debugLines`。
- debug line 当前包含：
  - `from`
  - `to`
  - `color`
- `PhysicsWorldSnapshot` 新增 `recentDebugLines`：
  - 由 manager 校验 provider debug line
  - 只暴露 line/color/backend/step 等稳定业务语义
  - 不暴露 Rapier debug buffer、world、collider 或 WASM runtime 对象
- `RapierPhysicsProvider` 现在会消费 `world.debugRender()`：
  - 将 flat vertices/colors buffer 转为 `PhysicsProviderDebugLine[]`
  - 对 Rapier color 做 0..1 facade 归一化
- playground provider smoke 新增 step：
  - `Physics provider debug lines`
- `phase-f-provider-smoke.manifest.json` 与 TS evaluator 已将 `Physics provider debug lines` 加入 allowed blocked step。
- 新增测试覆盖：
  - provider debug line report
  - invalid debug line rejection
  - Rapier provider debug line smoke
- 当前意义：
  - F1 Physics provider 已从 transform/contact/activation 继续推进到 debug draw observability；
  - F6 自动化可以观测 physics provider debug render 信号，同时保持 facade-only 边界。

## 61. 2026-05-14 F1 Physics Provider Body State Update

- `PhysicsProviderStepResult` 新增可选 `bodyStates`。
- body state 当前包含：
  - `sleeping`
  - `moving`
  - `ccdEnabled`
  - `linearVelocity`
  - `angularVelocity`
- `PhysicsBodySnapshot` 新增可选 `providerState`：
  - 由 manager 校验 provider body state
  - 只暴露 boolean / vector / backend / step 等稳定业务语义
  - 不暴露 Rapier rigid body 或 runtime object
- `RapierPhysicsProvider` 现在会基于 rigid body getter 输出 body state：
  - `isSleeping()`
  - `isMoving()`
  - `isCcdEnabled()`
  - `linvel()`
  - `angvel()`
- playground provider smoke 新增 step：
  - `Physics provider body state`
- `phase-f-provider-smoke.manifest.json` 与 TS evaluator 已将 `Physics provider body state` 加入 allowed blocked step。
- 新增测试覆盖：
  - provider body state report
  - invalid body state rejection
  - Rapier provider body state smoke
- 当前意义：
  - F1 Physics provider 不只可以配置 activation/sleep/CCD，也能从 provider 回读稳定 body runtime state；
  - F6 自动化可以观测 sleeping / CCD 等 provider 执行层状态，但仍保持 facade-only 边界。

## 62. 2026-05-14 F1 Physics Provider Step Metrics Update

- `PhysicsProviderStepResult` 新增可选 `stepMetrics`。
- step metrics 当前包含：
  - `totalMs`
  - `collisionDetectionMs`
  - `broadPhaseMs`
  - `narrowPhaseMs`
  - `solverMs`
  - `ccdMs`
  - `islandConstructionMs`
  - `userChangesMs`
- `PhysicsWorldSnapshot` 新增 `recentStepMetrics`：
  - 由 manager 校验 provider step metrics
  - metric 必须是 finite non-negative number 或 null/undefined
  - 只暴露 timing/backend/step 等稳定业务语义
- `RapierPhysicsProvider` 现在启用 `world.profilerEnabled` 并回传 Rapier timing：
  - `timingStep`
  - `timingCollisionDetection`
  - `timingBroadPhase`
  - `timingNarrowPhase`
  - `timingSolver`
  - `timingCcd`
  - `timingIslandConstruction`
  - `timingUserChanges`
- playground provider smoke 新增 step：
  - `Physics provider step metrics`
- `phase-f-provider-smoke.manifest.json` 与 TS evaluator 已将 `Physics provider step metrics` 加入 allowed blocked step。
- 新增测试覆盖：
  - provider step metrics report
  - invalid step metrics rejection
  - Rapier provider step metrics smoke
- 当前意义：
  - F1 Physics provider 从运行状态继续推进到 profiling/timing observability；
  - F6 自动化可以观测 provider 执行层指标，同时不暴露 Rapier profiler/runtime 对象。

## 63. 2026-05-14 F2 Compute Provider Dispatch Result Update

- `ComputeProvider.dispatchTask()` 现在可以返回 `ComputeProviderDispatchResult`。
- dispatch result 当前包含：
  - `status`: `completed` / `deferred` / `skipped`
  - `label`
  - `messages`
  - `metrics.resourceCount`
  - `metrics.runtimeBindingCount`
  - `metrics.bindGroupCount`
  - `metrics.workgroupCount`
  - `metrics.submittedCommandBufferCount`
  - `metrics.durationMs`
- `ComputeTaskSnapshot` 新增 `lastDispatchResult`：
  - 由 manager 归一化 provider 回传结果
  - metric 必须是 finite non-negative number；计数类 metric 必须是整数
  - `workgroupCount` 必须是 3 个正整数
  - messages 会 trim 并过滤空字符串
- `BasicComputeProvider` 默认回传 completed dispatch result。
- `WebGPUComputeProvider` 默认回传：
  - auto dispatch 时为 `completed`
  - 只准备 runtime、未 auto dispatch 时为 `deferred`
  - bind group / workgroup / submitted command buffer 等稳定 facade 指标
- playground provider smoke 新增 step：
  - `Compute provider dispatch result`
- dogfood compute runtime label 新增 `dispatch:<status>` 信号。
- `phase-f-provider-smoke.manifest.json` 与 TS evaluator 已将 `Compute provider dispatch result` 加入 allowed blocked step。
- 新增测试覆盖：
  - Basic provider 默认 dispatch result
  - provider dispatch result normalization
  - invalid dispatch result metric rejection
  - WebGPU auto-dispatch result metrics
- 当前意义：
  - F2 Compute provider 从“能 dispatch”推进到“dispatch 后有可观测结果”；
  - F6 自动化可以验证 compute provider 执行层结果，同时不暴露 GPU command encoder / pipeline / bind group runtime object。

## 64. 2026-05-14 F3 TSL Provider Activation Result Update

- `TSLProvider.compileGraph()` 现在可以返回 `TSLProviderActivationResult`。
- activation result 当前包含：
  - `status`: `compiled` / `applied` / `skipped`
  - `label`
  - `messages`
  - `metrics.materialBindingCount`
  - `metrics.runtimeBindingCount`
  - `metrics.materialOverrideCount`
  - `metrics.appliedObjectCount`
  - `metrics.durationMs`
- `TSLGraphSnapshot` 新增 `lastActivationResult`：
  - 由 manager 归一化 provider 回传结果
  - metric 必须是 finite non-negative number；计数类 metric 必须是整数
  - messages 会 trim 并过滤空字符串
  - manager 会在成功 activation 后补齐 material override / applied object / duration 等稳定 facade 指标
- `BasicTSLProvider` 默认回传 compiled activation result。
- playground provider smoke 新增 step：
  - `TSL provider activation result`
- dogfood TSL runtime label 新增 `activation:<status>` 信号。
- `phase-f-provider-smoke.manifest.json` 与 TS evaluator 已将 `TSL provider activation result` 加入 allowed blocked step。
- 新增测试覆盖：
  - Basic provider 默认 activation result
  - provider activation result normalization
  - invalid activation result metric rejection
- 当前意义：
  - F3 TSL provider 从 lifecycle scaffold 推进到 activation result observability；
  - F6 自动化可以验证 TSL provider 执行层结果，同时不暴露 Three.js material / node graph runtime object。

## 65. 2026-05-15 F4 WebGPU PostFX Provider Apply Result Update

- `WebGPUPostFXProvider.applyEffect()` 现在可以返回 `WebGPUPostFXProviderApplyResult`。
- apply result 当前包含：
  - `status`: `applied` / `deferred` / `skipped`
  - `label`
  - `messages`
  - `metrics.pipelineCount`
  - `metrics.postProcessingBindingCount`
  - `metrics.computePipelineCount`
  - `metrics.renderPipelineCount`
  - `metrics.submittedCommandBufferCount`
  - `metrics.gpuErrorCount`
  - `metrics.durationMs`
- `WebGPUPostFXEffectSnapshot` 新增 `lastApplyResult`：
  - 由 manager 归一化 provider 回传结果
  - metric 必须是 finite non-negative number；计数类 metric 必须是整数
  - manager 会在 enable 成功后补齐 pipeline / post-processing / duration 等稳定 facade 指标
- `createBasicWebGPUPostFXProvider()` 默认回传 applied apply result。
- `createWebGPUPostFXProvider()` 默认回传：
  - auto command path 时为 `applied`
  - 只准备 runtime、未 auto command submission 时为 `deferred`
  - compute/render pipeline count、submitted command buffer count、GPU error count 等稳定 facade 指标
- playground provider smoke 新增 step：
  - `WebGPU PostFX provider apply result`
- dogfood WebGPU PostFX runtime label 新增 `apply:<status>` 信号。
- `phase-f-provider-smoke.manifest.json` 与 TS evaluator 已将 `WebGPU PostFX provider apply result` 加入 allowed blocked step。
- 新增测试覆盖：
  - Basic provider 默认 apply result
  - provider apply result normalization
  - invalid apply result metric rejection
- 当前意义：
  - F4 WebGPU PostFX provider 从 command/error-scope path 推进到 apply result observability；
  - F6 自动化可以验证 PostFX provider 执行层结果，同时不暴露 GPU command encoder / render pass / pipeline runtime object。

## 66. 2026-05-15 F5 XR Runtime Provider Start Result Update

- `XRRuntimeProvider.requestSession()` 现在可以返回 `XRProviderStartResult`。
- start result 当前包含：
  - `status`: `started` / `deferred` / `skipped`
  - `label`
  - `messages`
  - `metrics.capabilityBindingCount`
  - `metrics.runtimeBindingCount`
  - `metrics.resolvedRuntimeBindingCount`
  - `metrics.requiredCapabilityCount`
  - `metrics.optionalCapabilityCount`
  - `metrics.durationMs`
- `XRSessionSnapshot` 新增 `lastStartResult`：
  - 由 manager 归一化 provider 回传结果
  - metric 必须是 finite non-negative number；计数类 metric 必须是整数
  - manager 会在 start 成功后补齐 capability / runtime binding / resolved runtime binding / duration 等稳定 facade 指标
- `createBasicXRRuntimeProvider()` 默认回传 started start result。
- `createWebXRRuntimeProvider()` 默认回传 started start result，并包含 WebXR session request 成功信息。
- playground provider smoke 新增 step：
  - `XR provider start result`
- dogfood XR runtime label 新增 `start:<status>` 信号。
- `phase-f-provider-smoke.manifest.json` 与 TS evaluator 已将 `XR provider start result` 加入 allowed blocked step。
- 新增测试覆盖：
  - Basic provider 默认 start result
  - provider start result normalization
  - invalid start result metric rejection
  - WebXR provider start result metrics
- provider smoke ready fixture 已同步 `XR provider start result` 步骤，并验证 evaluator 仍为 automation-ready。
- `runtimeContext.providers.xr` 现在会带上 `start:<status>`，导出的 JSON / Markdown report 可直接读到 XR provider start result。
- provider smoke evaluator 新增 `providerResultSignals` / `missingProviderResultSignals`，用于脚本侧直接观察 provider result 覆盖面；该字段不单独影响 automationReady。
- 当前意义：
  - F5 XR runtime provider 从 WebXR session/runtime binding prototype 推进到 start result observability；
  - F6 自动化可以验证 XR provider 执行层结果，同时不暴露 XRSession / reference space / hit-test source runtime object。

## 67. 2026-05-15 F6 Provider Result Coverage Update

- provider smoke evaluator 新增 `providerResultCoverage`：
  - `covered`
  - `missing`
  - `total`
  - `summary`
- CLI evaluator 与 TS evaluator 现在都会输出同一份 coverage 摘要。
- browser smoke runner 会把 `providerResultCoverage` 提升到输出 JSON 顶层，便于 CI / 本地脚本不用解析完整 evaluation 就能读取覆盖面。
- CLI evaluator 与 browser smoke runner 新增可选 `--min-provider-result-coverage <n|all>` 门槛；默认关闭，显式开启后 coverage 不足会返回非 0。
- playground `Provider smoke automation signal` 现在直接展示 provider result coverage summary。
- selftest 已覆盖 ready fixture 的 coverage 摘要与可选 coverage gate，当前 ready fixture 预期为 `1/5 provider result signals covered`。
- 当前意义：
  - F6 browser automation 不只判断 automation-ready，也能稳定观察 result observability 覆盖面；
  - 缺失 result signal 仍然是观测项，不会单独让 `automationReady=false`。

## 68. 2026-05-15 F6 Browser Smoke Selection Prep Update

- `SelectionFacade` 新增 `selectByName(name)`：
  - 通过稳定对象名称选择 scene object
  - 返回 boolean 表示是否找到对象
  - selection snapshot 仍是稳定序列化结构，不暴露 Three.js 对象
- `EngineKernel.selectSceneObjectByName()` 会把对象名称解析为 selection snapshot，并交给 `SelectionManager.select()`。
- browser smoke runner 新增 `--prepare-selection <name>`：
  - 在执行 provider smoke 前通过 `engine.selection.selectByName()` 准备 selection
  - 找不到对象时不访问内部 runtime，不把底层对象暴露给 automation bridge
- browser smoke runner 新增 `--load-model-url` / `--load-model-extension`：
  - 在执行 provider smoke 前通过 `engine.assets.loadModelFromURL()` 加载外部 fixture model
  - 不在 automation bridge 内部创建私有 scene object
- 新增内置轻量 OBJ fixture：
  - `apps/playground/public/fixtures/phase-f-provider-smoke.obj`
  - fixture object 名称为 `PhaseFProviderSmokeFixture`
- browser smoke runner 新增 `--use-provider-smoke-fixture`：
  - 加载内置 OBJ fixture
  - 自动选择 `PhaseFProviderSmokeFixture`
  - 默认 WebGL browser smoke 可覆盖 Physics provider start / step / body state / step metrics / debug lines
- playground 支持 `?backend=auto|webgl|webgpu`，browser smoke runner 新增 `--backend` 参数用于显式请求 backend。
- 在支持 WebGPU 的浏览器环境中，以下命令当前可达到 `5/5 provider result signals covered`：
  - `pnpm --filter playground run smoke:provider-browser:serve -- --backend webgpu --use-provider-smoke-fixture --min-provider-result-coverage 3`
- evaluator 现在可以从 passed smoke steps 中提取 result signal，例如 `Physics provider step metrics` 会计入 `providerResultSignals.physics = "step metrics"`。
- 当前意义：
  - F6 browser automation 现在可以在已有模型/命名对象场景中自动解除 TSL / Physics 的 selection precondition；
  - 内置 fixture smoke 当前可将 provider result coverage 从 `1/5` 提升到 `2/5`；
  - 默认无模型场景仍保持 expected blocked，不伪造 selection。

## 69. 2026-05-15 F6 WebGPU Browser Smoke Coverage Update

- playground 支持通过 URL 参数请求 backend：
  - `?backend=auto`
  - `?backend=webgl`
  - `?backend=webgpu`
- browser smoke runner 新增 `--backend <auto|webgl|webgpu>`，用于在真实页面执行层显式请求 backend。
- browser smoke runner 输出新增 `requestedBackend`，便于从自动化 JSON 顶层确认本次请求的 backend 口径。
- browser smoke runner 输出新增 `ok` / `suggestedExitCode`：
  - `ok` 汇总 `automationReady` 与 coverage gate 判定
  - `suggestedExitCode` 暴露当前结果对应的建议退出码
  - 完整 JSON 与 summary JSON 均包含这两个字段
- browser smoke runner 输出新增 `outputSchemaVersion`，由 `phase-f-provider-smoke.manifest.json` 统一声明。
- browser smoke runner 输出新增 `reasons`：
  - 成功时为空数组
  - 未通过时包含稳定原因，例如 `scenario-not-matched`、`automation-not-ready`、`provider-result-coverage-gate`
- CLI evaluator 与 browser runner 现在共享 `resolveProviderSmokeRunOutcome(evaluation, coverageGate)`：
  - 统一生成 `ok`
  - 统一生成 `suggestedExitCode`
  - 统一生成 `reasons`
- CLI evaluator 与 browser runner 现在共享 `parseCoverageMinimum(value)`，统一 coverage gate 参数解析。
- `phase-f-provider-smoke.manifest.json` 新增 `runOutcomeReasons` 与 `coverageGate` contract，避免脚本侧硬编码枚举和范围。
- `phase-f-provider-smoke.manifest.json` 新增 `outputFields` 与 `browserSummaryFields`，让自动化输出字段集合可机读。
- browser smoke runner 新增 `--summary-only`：
  - stdout 只打印精简 evaluation
  - `--output` 仍保存完整 report / evaluation JSON
  - 适合本地自动化或 CI-adjacent 日志
- browser smoke runner 新增 `--summary-output <path>`：
  - 单独保存轻量 summary artifact
  - 可与 `--output <path>` 同时使用，分别保留精简判定与完整 report
- browser smoke runner 新增无浏览器 selftest：
  - `pnpm --filter playground run smoke:provider-browser:selftest`
  - 覆盖 `--min-provider-result-coverage` 解析边界
  - 覆盖 summary 输出不会泄露完整 report / evaluation
- browser smoke runner 的 `--min-provider-result-coverage` 现在与离线 evaluator 使用一致的参数校验：
  - 支持 `0..5`
  - 支持 `all`
  - 超过 provider result signal 总数会直接报错
- playground 新增专用 npm script：
  - `pnpm --filter playground run smoke:provider-browser:webgpu-fixture`
  - 等价于带 WebGPU backend、内置 OBJ fixture、coverage gate 与精简 stdout 的 browser smoke 验证路径
- 在支持 WebGPU 的浏览器环境中，以下命令当前可达到 `5/5 provider result signals covered`：
  - `pnpm --filter playground run smoke:provider-browser:serve -- --backend webgpu --use-provider-smoke-fixture --min-provider-result-coverage 3`
- 当前已验证信号包括：
  - `providerResultSignals.tsl="activation:applied"`
  - `providerResultSignals.compute="dispatch:completed"`
  - `providerResultSignals.webgpuPostfx="apply:applied"`
  - `providerResultSignals.xr="start:started"`
  - `providerResultSignals.physics="step metrics"`
- 当前意义：
  - F6 browser automation 已从“真实页面可运行”推进到“WebGPU fixture 可覆盖 F1-F5 provider result signal”；
  - coverage gate 仍是显式开启项，不会默认改变 `automationReady` 判定；
  - 自动化桥仍只返回 report / evaluation / status，不暴露 GPU / XR / physics runtime object。

## 70. 2026-05-19 Phase F Alpha Complete Update

- 阶段 F 当前建议标记为 `alpha complete`。
- F1-F5 已完成首轮真实 provider alpha path：
  - Physics / Rapier provider
  - WebGPU compute provider
  - TSL provider lifecycle 与 activation result
  - WebGPU PostFX provider apply result
  - XR runtime provider start result
- F6 已完成自动化收口：
  - provider smoke workflow / artifact / evaluator
  - browser automation runner
  - WebGPU fixture `5/5 provider result signals covered`
  - 默认 fixture `2/5 provider result signals covered`
  - coverage gate 数字与 `all` 语义
  - `ok / suggestedExitCode / reasons`
  - `outputSchemaVersion`
  - `outputFields / browserSummaryFields` manifest contract
- 已验证：
  - `pnpm --filter @cerebro3d/core test`
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter playground run build`
  - `pnpm --filter playground run smoke:provider-report:fixture`
  - `pnpm --filter playground run smoke:provider-report:selftest`
  - `pnpm --filter playground run smoke:provider-browser:selftest`
  - `pnpm --filter playground run smoke:provider-browser:webgpu-fixture`
  - `pnpm --filter playground run smoke:provider-browser:serve -- --use-provider-smoke-fixture --min-provider-result-coverage 2 --summary-only`
  - `pnpm --filter playground run smoke:provider-browser:serve -- --backend webgpu --use-provider-smoke-fixture --min-provider-result-coverage all --summary-only`
- 后续真实设备 XR、PostFX render graph、多 pass compute、真实 TSL node material graph、Physics collision/material/filter 深挖，建议进入下一阶段或后续 provider hardening，不阻塞 F 阶段 alpha 收口。
