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
- 阶段 F：正式启动

阶段 F 当前状态：

| 主线 | 当前状态 | 建议结论 |
| --- | --- | --- |
| F1 Physics Provider | 未开始 | 推荐第一优先级，业务价值直观，adapter 边界清晰 |
| F2 Compute Provider | 未开始 | 推荐第二优先级，可验证 WebGPU resource/runtime binding 设计 |
| F3 TSL Provider | 未开始 | 依赖更明确的 node graph / material provider 边界 |
| F4 WebGPU PostFX Provider | 未开始 | 依赖真实 pipeline / pass / render graph adapter |
| F5 XR Runtime Provider | 未开始 | 依赖真实浏览器 WebXR lifecycle 与设备能力验证 |
| F6 Examples / Automation | 未开始 | 应穿插推进，用于沉淀真实 provider dogfood |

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
