# Cerebro3D-SDK 阶段 D 双后端架构接入清单

## 1. 文档目的

本文档用于把阶段 D 的目标拆成可执行 checklist，帮助团队明确：

- 阶段 D 需要建立哪些双后端基础能力
- 当前哪些前置条件已经具备
- 哪些能力应先做抽象、哪些能力应后做接入
- 阶段 D 的验收口径应该如何定义

本文档默认配合以下文档一起使用：

- [cerebro3d-task-plan.md](./cerebro3d-task-plan.md)
- [cerebro3d-phase-c-checklist.md](./cerebro3d-phase-c-checklist.md)
- [cerebro3d-standards-alignment-check.md](./cerebro3d-standards-alignment-check.md)
- [standards/cerebro3d-sdk-development-guidelines.md](./standards/cerebro3d-sdk-development-guidelines.md)

## 2. 阶段 D 目标复述

阶段 D 的目标不是继续增加业务层 facade 数量，而是把当前 SDK 从 `WebGL-only` 渲染内核升级为“可探测、可切换、可回退、可异步启动”的双后端架构。

这一阶段优先解决：

- 当前渲染链路直接绑定 `WebGLRenderer`
- 引擎启动仍以同步模式为主，不适合接入 `WebGPURenderer`
- 缺少统一 capability 探测和 backend 选择层
- 缺少明确的 fallback 语义和诊断信息
- 当前上层 manager 与渲染后端边界仍不够稳定

## 3. 当前阶段结论

结合当前实现，阶段 D 当前状态建议定义为：

- 阶段 A、B、C 已按当前任务规划与验收口径完成
- 双后端架构所需的 facade-only 对外模型、类型化事件、配置中心、交互/资源/视觉层已经具备前置基础
- 当前阶段 D 尚未正式开始，后端抽象、异步启动与 WebGPU 接入仍待落地
- 因此前续工作的重点应从“补业务闭环”切换为“建立渲染后端抽象层”

当前阶段 D 状态建议口径：

- `CapabilityManager`：未开始
- `RenderBackendManager`：未开始
- `WebGLBackend`：未开始
- `WebGPUBackend`：未开始
- 异步引擎启动：未开始
- fallback 诊断策略：未开始

## 4. 推荐落地顺序

建议阶段 D 按以下顺序推进：

1. `CapabilityManager`
2. `IRenderBackend` 与 `RenderBackendManager`
3. `WebGLBackend`
4. 引擎启动异步化
5. `WebGPUBackend`
6. fallback 与诊断收口

原因是：

- 先把 capability 探测与 backend 协议定义清楚，后续接入才不会反复返工
- 先迁移 `WebGLBackend`，可以用最小风险验证抽象层是否成立
- 引擎创建异步化是 `WebGPUBackend` 的必要前置
- `WebGPUBackend` 应在已有抽象和 WebGL 回归链路稳定后再接入

## 5. 核心模块清单

### 5.1 `CapabilityManager`

职责：

- 统一承接运行环境能力探测
- 区分 WebGPU、WebGL 和关键图形能力状态
- 生成稳定 capability 快照，供 facade、诊断与 backend 选择使用

首轮建议：

- 探测 WebGPU 是否可用
- 探测 WebGL 是否可用
- 生成基础 feature matrix
- 明确记录 capability 来源与失败原因

首轮验收：

- 业务侧可通过 `engine.capabilities.state` 读取 backend 候选信息
- 能区分“支持 WebGPU”“仅支持 WebGL”“需要 fallback”

后续待补：

- 更细粒度的 WebGPU / WebGL 特性矩阵
- 扩展、精度、纹理格式、MSAA 等能力识别
- 与高级能力模块的 feature gating 联动

### 5.2 `RenderBackendManager`

职责：

- 定义统一渲染后端协议
- 屏蔽 `WebGLRenderer` 与 `WebGPURenderer` 差异
- 承担 backend 选择、生命周期和 fallback 调度

首轮建议：

- 定义 `IRenderBackend`
- 提供统一 `init / render / resize / dispose`
- 提供统一 `canvas` 与基础 diagnostics 读取入口
- 支持 `auto / webgl / webgpu` 三种 backend 策略

首轮验收：

- `EngineKernel` 不再直接持有具体渲染后端实现细节
- backend 选择逻辑有统一入口，而不是散落在多个 manager 中

后续待补：

- 更细的 backend 热切换或重建策略
- 更完整的渲染态快照和性能遥测
- 与后处理、阴影、材质高级能力的 backend 适配矩阵

### 5.3 `WebGLBackend`

职责：

- 承接当前已有 `WebGLRenderer` 渲染链路
- 作为双后端抽象的第一条落地实现
- 为后续 WebGPU 对齐接口提供参考实现

首轮建议：

- 将当前 WebGL renderer 初始化迁移进 backend
- 将 render / resize / dispose 逻辑收口到 backend
- 保持现有 viewport、render loop、diagnostics 链路可继续工作

首轮验收：

- `backend: 'webgl'` 时 playground 行为不退化
- 阴影、后处理、交互、环境、gizmo 等现有能力在 WebGL backend 下可继续运行

后续待补：

- 更细的 WebGL 配置治理
- 更完整的上下文丢失、重建与诊断策略

### 5.4 `WebGPUBackend`

职责：

- 承接 `WebGPURenderer`
- 建立最小 WebGPU 渲染可用链路
- 在支持环境中提供真实 WebGPU 启动入口

首轮建议：

- 接入 `WebGPURenderer`
- 实现异步初始化
- 实现最小 scene render / resize / dispose
- 明确初始化失败时的 fallback 行为

首轮验收：

- `backend: 'webgpu'` 在支持环境中可完成最小场景渲染
- 初始化失败时可明确回退，不出现半初始化状态

后续待补：

- 更完整的材质、阴影、后处理适配
- 更细的 capability gating
- 为阶段 E 的 `TSL / Compute / WebGPUPostFX` 打前站

### 5.5 异步引擎启动

职责：

- 将引擎创建升级为异步生命周期
- 为 capability 探测、backend 初始化和 fallback 腾出稳定流程
- 统一启动态、失败态和完成态诊断

首轮建议：

- 新增 `CerebroEngine.create(...)`
- 明确 `create -> init -> running -> dispose` 生命周期
- 为启动失败和 fallback 增加稳定 diagnostics

首轮验收：

- `auto` 模式下可稳定完成“探测 -> 选择 backend -> 初始化 -> 运行”
- 上层 facade 初始化后语义保持稳定

后续待补：

- 更细的启动阶段事件
- 更丰富的启动超时、重试和降级策略

## 6. 当前完成矩阵

| 能力项 | 当前状态 | 当前结论 |
| --- | --- | --- |
| D1 CapabilityManager | 未开始 | 阶段 D 首个前置抽象，需优先落地 |
| D2 RenderBackendManager | 未开始 | 双后端核心调度层，需在 WebGPU 接入前先建立 |
| D3 WebGLBackend | 未开始 | 应先迁移当前 WebGL 链路，验证 backend 抽象成立 |
| D4 WebGPUBackend | 未开始 | 依赖 capability、backend 协议和异步启动完成后再接入 |
| D5 异步引擎启动 | 未开始 | 是 WebGPU 和 fallback 稳定化的必要前置 |

## 7. 当前验收标准

阶段 D 当前轮次建议至少达到以下最低口径：

- 支持 `backend: 'auto' | 'webgl' | 'webgpu'`
- `auto` 模式可稳定完成 backend 选择
- WebGPU 不可用时能明确回退到 WebGL
- 引擎启动流程稳定异步化
- diagnostics 中可读到最终 backend、fallback 状态和原因
- playground、单测和类型检查在 `webgl` 路径下继续通过

## 8. 当前未完成项清单

当前以下内容都不应视为阶段 D 已完成：

- `IRenderBackend` 统一协议落地
- `WebGLBackend` 迁移完成
- `WebGPUBackend` 最小接入
- `CerebroEngine.create(...)` 异步启动完成
- fallback 诊断与事件收口
- backend 选择策略 dogfood 和验证

## 9. 开发约束

- 阶段 D 继续坚持 facade-only 对外语义
- 不把 `WebGLRenderer`、`WebGPURenderer` 直接作为主业务 API 暴露
- 不回退到旧平铺兼容层设计
- 先完成抽象层和 WebGL 迁移，再接入 WebGPU
- 所有阶段 D 工作都需要保证现有 WebGL 行为可验证、不退化
- capability、fallback 和启动失败都必须进入统一 diagnostics 语义

## 10. 推荐迭代拆分

### D1 轮：后端抽象与同步世界拆解

- `CapabilityManager`
- `IRenderBackend`
- `RenderBackendManager`
- `WebGLBackend`
- `EngineKernel` 渲染依赖改接 backend 协议

### D2 轮：异步启动与 WebGPU 最小闭环

- `CerebroEngine.create(...)`
- `WebGPUBackend`
- fallback 诊断
- playground backend 切换 dogfood

## 11. 结语

阶段 D 的核心不是“让 WebGPU 跑起来”这么单一，而是把整个 SDK 的渲染层从单后端实现升级为可持续演进的双后端架构。

阶段 A、B、C 已经为 facade、资源、交互、视觉和业务增强层铺好了基础。阶段 D 接下来最值得优先推进的，是先把 capability 与 backend 抽象层做扎实，再在这个基础上接入异步启动和 WebGPU 最小闭环。
