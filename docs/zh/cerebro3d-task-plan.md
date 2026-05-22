# Cerebro3D-SDK 任务规划

## 1. 规划目标

本文档基于以下两部分信息制定：

- 已确定的能力规划与 V2 架构方向
- 当前仓库 `packages/core` 的真实代码现状

任务规划目标不是一次性覆盖所有能力，而是把当前项目从“基础模型浏览器底座”逐步推进到“面向业务研发、可扩展、可演进、可支持 WebGPU 的工业级 SDK 架构”。

该 SDK 的产品定位不是服务 Three.js 专家，而是优先服务对 Three.js 不熟悉、但需要快速接入 3D 能力的业务开发者与平台研发团队。

因此本规划默认遵循以下总体目标：

- 业务侧接入简单
- API 稳定且语义化
- 内部架构可持续演进
- 能力可灰度、可降级
- 运行状态可观测
- 出现问题后可定位、可诊断

相关配套文档：

- `docs/zh/standards/README.md`：规范目录导航页，用于快速定位各类标准文档
- `docs/zh/standards/cerebro3d-sdk-development-guidelines.md`：约束 SDK 的总体开发规范、API 设计原则、模块边界与评审标准
- `docs/zh/standards/cerebro3d-coding-standards.md`：约束 TypeScript 代码风格、命名、文件组织、类型约束与日常编码习惯
- `docs/zh/standards/cerebro3d-directory-template-guidelines.md`：约束目录分层、文件放置规则与常用模块模板骨架
- `docs/zh/cerebro3d-phase-a-scaffold-checklist.md`：给出阶段 A 首批核心文件、依赖顺序与最小闭环脚手架清单
- `docs/zh/cerebro3d-phase-f-checklist.md`：记录真实 provider alpha 接入阶段与 F6 automation 收口
- `docs/zh/cerebro3d-phase-g-provider-hardening-checklist.md`：记录 provider hardening 阶段拆分与首批 G1 Physics hardening 入口
- `docs/zh/cerebro3d-phase-g-physics-joint-sensor-contract-proposal.md`：记录 G1.4 joint / sensor / trigger contract proposal 与 provider adapter 边界
- `docs/zh/standards/cerebro3d-error-diagnostics-guidelines.md`：约束错误码、日志、诊断、降级事件与问题定位标准

## 2. 当前代码现状总结

结合当前代码，项目已经具备：

- `CerebroEngine` 门面入口
- `SceneManager`
- `RendererManager`
- `CameraManager`
- `LightingManager`
- `ModelLoaderManager`
- `HelperManager`
- `EventBus`

当前已打通的主流程：

- 初始化场景
- 初始化渲染器
- 初始化相机与轨道控制
- 初始化灯光
- 加载模型
- 模型加入场景后自动调光和自动聚焦
- 启动渲染循环

当前主要问题：

- `index.ts` 聚合职责过多
- `CameraManager` 同时管理相机与 OrbitControls
- `RendererManager` 直接绑定 WebGL，后续难以引入 WebGPU
- `EventBus` 无类型约束
- 没有 object/transform/interaction/material/texture/environment 层
- 模型加载器职责偏重，未来会变成资源中心瓶颈
- 当前生命周期还是同步启动模式，不适合 WebGPU

## 3. 任务规划原则

- 对外统一门面，不要求业务侧理解内部 manager 分层
- 对内模块化装配，基础能力内建，高级能力按配置启用
- 核心 API 以业务语义为中心，而不是直接暴露 Three.js 原生抽象
- 优先封装高频、稳定、复用价值高的能力，不追求一次性平铺全部底层细节
- 通过插件机制与受控底层扩展口承接 Three.js 的完整能力边界
- 能力启用必须支持 feature 开关、灰度发布、能力探测与 fallback
- 日志、事件、错误码、诊断信息必须统一收口，避免问题不可定位
- 先补基础层，再扩业务层，最后扩高级层
- 先做结构重构，再做新能力堆叠
- 优先做对后续影响最大的模块
- 所有任务都尽量可独立验收
- 所有阶段都应保证 playground 可继续运行

进一步约束如下：

- 业务侧默认只通过 `CerebroEngine` 等统一入口接入，不直接依赖内部 `Manager`
- SDK 目标是“承载 Three.js 的能力边界”，而不是“把全部 Three.js API 原样暴露给业务方”
- 对外能力分三层：高频核心能力、高级 feature/plugin、受控底层 escape hatch
- 任何后端差异都优先在 SDK 内部消化，而不是转嫁给业务侧
- 任何高成本或高风险能力都必须有禁用、降级或替代路径

## 4. 总体阶段划分

建议拆成 5 个阶段推进。

阶段推进顺序需要同时服务两个目标：

- 先建立统一门面、配置中心、能力装配与诊断底座
- 再逐步扩展业务能力、高级能力和双后端能力

### 阶段 A：基础架构收敛

目标：

- 把当前项目从“可跑”整理成“可持续扩展”

重点产出：

- `ConfigManager`
- 类型化事件系统
- `CameraManager` 与 `ControlsManager` 解耦
- `RendererManager` 职责拆分
- `ObjectManager` / `TransformManager` / `BoundsManager`

### 阶段 B：基础交互与资源层

目标：

- 把基础 Viewer 升级成可被业务直接接入的 Scene SDK 初版

重点产出：

- `InteractionManager`
- `SelectionManager`
- `MaterialManager`
- `TextureManager`
- `EnvironmentManager`
- `AssetCacheManager`

### 阶段 C：视觉与业务增强层

目标：

- 具备更真实的业务项目接入能力

重点产出：

- `ShadowManager`
- `PostProcessingManager`
- `AnimationManager`
- `TimeManager`
- `HighlightManager`
- `GizmoManager`

### 阶段 D：双后端架构接入

目标：

- 从 WebGL-only 走向 WebGL + WebGPU 双后端

重点产出：

- `CapabilityManager`
- `RenderBackendManager`
- `WebGLBackend`
- `WebGPUBackend`
- 异步引擎启动
- fallback 策略

### 阶段 E：高级能力

目标：

- 为平台化和高级图形能力做扩展

重点产出：

- `TSLManager`
- `ComputeManager`
- `WebGPUPostFXManager`
- `XRManager`
- `PhysicsManager`

## 5. 详细任务拆解

### 5.1 阶段 A：基础架构收敛

#### A1. 新增 ConfigManager

目标：

- 把当前散落在各 manager 中的默认配置统一收口

任务项：

- 定义 `EngineOptions` 扩展结构
- 提供默认配置对象
- 提供浅合并 / 深合并能力
- 将 `dracoPath` 从 `index.ts` 中迁移到统一配置层
- 为 renderer、camera、controls、lighting 预留配置

验收标准：

- 引擎初始化配置统一从 `ConfigManager` 获取
- `index.ts` 不再手写默认值拼装逻辑

#### A2. 升级 EventBus 为类型化事件系统

目标：

- 让事件参数和事件名具备类型约束

任务项：

- 定义 `EngineEventMap`
- 重构 `on/off/emit`
- 把现有 `resize`、`beforeRender`、`modelBoundsCalculated`、资源加载事件纳入事件表
- 保持旧逻辑最小代价迁移

验收标准：

- 关键事件不再使用裸 `string + any[]`
- 现有 manager 可编译通过并正常协作

#### A3. 拆分 CameraManager 与 ControlsManager

目标：

- 消除相机与 controls 耦合

任务项：

- `CameraManager` 只负责 camera 本体与相机状态
- 新增 `ControlsManager` 管理 OrbitControls
- 自动聚焦逻辑决定放在 `CameraFitManager` 或保留在 `CameraManager` 的过渡层

验收标准：

- 相机逻辑与交互控制逻辑清晰分离
- playground 行为不退化

#### A4. 拆分 RendererManager 职责

目标：

- 为后续 WebGPU 做准备

任务项：

- 把循环逻辑拆到 `RenderLoopManager`
- 把 resize / pixelRatio 逻辑拆到 `ViewportManager`
- 保留 `RendererManager` 过渡职责，后续继续演进成 `RenderBackendManager`

验收标准：

- 渲染器职责不再包办初始化、循环、尺寸管理全部工作

#### A5. 新增 ObjectManager / TransformManager / BoundsManager

目标：

- 补齐场景图基础操作层

任务项：

- `ObjectManager`：add/remove/find/findByName/traverse/dispose
- `TransformManager`：setPosition/setRotation/setScale/setTransform/lookAt/resetTransform
- `BoundsManager`：计算包围盒、中心点、尺寸、fit 数据

验收标准：

- `index.ts` 不再直接频繁操作原始 `scene.add`
- 自动聚焦与灯光适配依赖 `BoundsManager`

### 5.2 阶段 B：基础交互与资源层

#### B1. 新增 InteractionManager

目标：

- 建立统一的拾取入口

任务项：

- 管理 `Raycaster`
- 统一监听 pointer 事件
- 实现 click / hover / dblclick
- 返回命中对象和命中点

验收标准：

- playground 中可点击模型并获取对象

#### B2. 新增 SelectionManager

目标：

- 在拾取能力之上建立选择系统

任务项：

- 单选
- 清空选择
- 当前选中对象状态维护

验收标准：

- 可以获取当前 selected object

#### B3. 新增 MaterialManager / TextureManager

目标：

- 建立统一材质与纹理层

任务项：

- 材质工厂
- 基础材质应用与替换
- 纹理加载
- 纹理缓存基础版

验收标准：

- 模型加载后可统一改材质
- 支持从 URL 加载基础纹理

#### B4. 新增 EnvironmentManager

目标：

- 建立环境光照和场景环境入口

任务项：

- 环境贴图设置
- 背景纹理和环境贴图分离
- PMREM 预留结构

验收标准：

- 支持基础 HDRI 或后续兼容接口

#### B5. 新增 AssetCacheManager

目标：

- 避免重复加载资源

任务项：

- URL 缓存
- 引用计数雏形
- 加载器结果复用

验收标准：

- 相同 URL 资源重复请求可命中缓存

### 5.3 阶段 C：视觉与业务增强层

#### C1. ShadowManager

任务项：

- castShadow / receiveShadow
- shadowMapType
- 阴影质量预设

#### C2. PostProcessingManager

任务项：

- EffectComposer 基础管线
- RenderPass
- Bloom
- Outline
- FXAA

#### C3. AnimationManager + TimeManager

任务项：

- `Clock`
- `AnimationMixer`
- clip 播放 / 停止
- 通用时间更新机制

#### C4. HighlightManager

任务项：

- 选中高亮
- hover 高亮
- 后续 outline 联动

#### C5. GizmoManager

任务项：

- `TransformControls`
- 选中对象变换

### 5.4 阶段 D：双后端架构接入

#### D1. CapabilityManager

任务项：

- WebGPU 支持检测
- WebGL 能力信息读取
- 功能矩阵生成

#### D2. RenderBackendManager

任务项：

- 定义 `IRenderBackend`
- 引擎按策略选择 backend
- 提供统一 render/resize/dispose

#### D3. WebGLBackend

任务项：

- 把当前 `WebGLRenderer` 逻辑迁移进去

#### D4. WebGPUBackend

任务项：

- 接入 `WebGPURenderer`
- 异步初始化
- 最小场景渲染

#### D5. 引擎启动异步化

任务项：

- 新增 `CerebroEngine.create`
- 保留过渡 API 或在文档中声明破坏性升级

#### D 阶段当前推进记录（2026-04-11）

当前代码已完成以下最小闭环：

- `D1 CapabilityManager`：已落地 WebGL / WebGPU 基础能力探测、feature 集合、diagnostics 写入
- `D2 RenderBackendManager`：已落地 `IRenderBackend`、`auto | webgl | webgpu` 选择、统一生命周期
- `D3 WebGLBackend`：已从原渲染链路中抽离并纳入统一后端抽象
- `D4 WebGPUBackend`：已接入最小 `three/webgpu` backend，支持异步初始化与最小场景渲染
- `D5 引擎启动异步化`：已通过 `CerebroEngine.create(...)` 与 `EngineKernel.create(...)` 落地

当前仍未完成的 D 阶段差距：

- WebGPU 下 `environment / postprocessing / shadow` 的正式能力实现仍未完成，当前以显式能力分支和保守降级为主
- `auto` 策略下的结构化 fallback / degradation 摘要已初步形成，但更细粒度的运行时门控与能力事件仍可继续收口
- 双后端场景下的最小 `feature` 配置骨架已建立，但尚未全面承接真实能力门控

下次开始节点建议：

- 从 `D4` 后续配套节点继续，优先补齐 WebGPU 下 `environment / postprocessing / shadow` 的正式能力边界
- 继续让 `recentDegradations` 承接更细粒度的运行时变化，并与正式能力实现保持一致

### 5.5 阶段 E：高级能力

#### E1. TSLManager

- 节点材质入口
- 后续 WebGPU 材质路线

#### E2. ComputeManager

- 基础 compute 任务管理
- 为 GPU 粒子和数据预处理预留

#### E3. WebGPUPostFXManager

- 节点后处理
- 与 WebGL PostProcessingManager 分离

#### E4. XRManager

- WebXR 初始化入口

#### E5. PhysicsManager

- 物理引擎适配层预留

## 6. 推荐优先级排序

按你们当前代码基础，建议严格按下面顺序推进：

1. `ConfigManager`
2. 类型化 `EventBus`
3. `ObjectManager`
4. `TransformManager`
5. `BoundsManager`
6. `ControlsManager`
7. `RenderLoopManager`
8. `ViewportManager`
9. `InteractionManager`
10. `MaterialManager`
11. `TextureManager`
12. `EnvironmentManager`
13. `ShadowManager`
14. `PostProcessingManager`
15. `AnimationManager`
16. `CapabilityManager`
17. `RenderBackendManager`
18. `WebGPUBackend`
19. `TSLManager`

## 7. 任务依赖关系

几个关键依赖关系如下：

- `InteractionManager` 依赖 `ObjectManager`、`CameraManager`、`Renderer` DOM
- `SelectionManager` 依赖 `InteractionManager`
- `HighlightManager` 依赖 `SelectionManager` 与 `MaterialManager`
- `ShadowManager` 依赖 `Renderer` 与 `LightingManager`
- `PostProcessingManager` 依赖渲染层拆分完成
- `WebGPUBackend` 依赖 `RenderBackendManager` 与异步启动模式
- `TSLManager` 依赖 WebGPU 基础接入

## 8. 近期建议按迭代执行

如果按 2 周一个迭代，建议这样排：

### Sprint 1

- `ConfigManager`
- 类型化 `EventBus`
- `ObjectManager`
- `TransformManager`
- `BoundsManager`

### Sprint 2

- `ControlsManager`
- `RenderLoopManager`
- `ViewportManager`
- `InteractionManager`

### Sprint 3

- `MaterialManager`
- `TextureManager`
- `EnvironmentManager`
- `AssetCacheManager`

### Sprint 4

- `ShadowManager`
- `PostProcessingManager`
- `SelectionManager`
- `HighlightManager`

### Sprint 5

- `AnimationManager`
- `CapabilityManager`
- `RenderBackendManager`
- `WebGLBackend` 重构

### Sprint 6

- `WebGPUBackend`
- 异步引擎启动
- 基础 WebGPU 验证

## 9. 每阶段验收口径

### 阶段 A 验收

- 现有 playground 正常运行
- 核心 manager 职责更清晰
- 事件类型明确
- 场景图基础层补齐

### 阶段 B 验收

- 可以点击对象
- 可以选择对象
- 可以统一改材质和贴图
- 环境层接口建立

### 阶段 C 验收

- 可以开阴影
- 可以开基础后处理
- 可以播放模型动画

### 阶段 D 验收

- `backend: 'auto' | 'webgl' | 'webgpu'` 可用
- WebGPU 不可用时能明确回退
- engine 启动流程稳定

### 阶段 E 验收

- 已具备高级图形扩展入口

## 10. 结论

结合当前代码，最重要的不是立刻堆更多 Three.js 功能，而是先把“基础架构可扩展性”补起来。

当前最值得优先启动的任务是：

- `ConfigManager`
- 类型化事件系统
- `ObjectManager`
- `TransformManager`
- `BoundsManager`
- `ControlsManager`
- `RenderLoopManager`

这几项做完后，后续交互、材质、后处理、WebGPU 才会真正顺畅接入。

## 11. 关联文档

- [threejs-capability-roadmap.md](./threejs-capability-roadmap.md)
- [threejs-full-capability-checklist.md](./threejs-full-capability-checklist.md)
- [cerebro3d-architecture-v2.md](./cerebro3d-architecture-v2.md)




#### D 阶段增量推进记录（2026-04-15）

当前代码已继续完成以下 D 阶段配套收口：

- `fallback` 摘要已从“只有 `fallbackApplied / fallbackReason`”升级为更正式模型：
  - 新增 `selectionMode`
  - 新增 `selectionReason`
  - 已正式区分：
    - 显式请求
    - `auto` 选择 `webgl` 稳定默认值
    - `auto` 在 `webgl` 不可用时回退到 `webgpu`
- `RenderBackendManager` 已补自动选择与自动回退事件：
  - `rendererAutoDefaultSelected`
  - `rendererFallbackApplied`
- 双后端场景下的最小 `feature` 配置骨架已建立：
  - `features.environment.enabled`
  - `features.postprocessing.enabled`
  - `features.shadow.enabled`
- diagnostics snapshot 已新增 `featureConfig` 摘要。
- diagnostics snapshot 已新增 `recentDegradations` 结构化缓冲区，当前已接入：
  - `renderer` auto fallback
  - `environment` feature-disabled / degraded
  - `postprocessing` feature-disabled / unsupported
  - `shadow` feature-disabled / unsupported
- `recentDegradations` 已开始承接更细粒度的 runtime 变化：
  - `environment.setEnvironmentMapFromURL(...)` 在 WebGPU 降级直通纹理路径时会写入 runtime degradation
  - `postprocessing` 在 unsupported / feature-disabled 状态下接收运行时语义切换时会写入 runtime degradation
  - `shadow` 在 unsupported / feature-disabled 状态下接收运行时开关与对象级操作时会写入 runtime degradation

当前 D 阶段仍未完成的差距收敛为：

- WebGPU 下 `environment / postprocessing / shadow` 的正式能力实现仍未完成，当前仍以显式能力边界和保守降级为主
- 最小 `feature` 配置骨架虽然已经建立，但尚未全面承接真实能力门控与灰度语义
- `recentDegradations` 已形成独立缓冲区模型，并已接入 render/environment/postprocessing/shadow；当前已开始承接 runtime 降级变化，后续重点转向更细粒度运行时门控与正式能力实现

#### D 阶段增量推进记录（2026-04-17 PostProcessing）

当前代码已继续完成以下 D 阶段配套收口：

- `PostProcessingManager` 在 WebGPU 下已从整体 `unsupported` 收敛为正式 `degraded`
- 当前已稳定支持：
  - `toneMapping`
  - `toneMappingExposure`
  - `outputColorSpace`
  - `resolutionStrategy / resolutionScale / effectiveResolutionScale`
- WebGPU 下仍明确禁用 composer 依赖能力：
  - `Bloom`
  - `Outline`
  - `FXAA`
- runtime degradation 已细化为“仅在真实发生能力受限时写入”：
  - WebGPU 下单纯 `output / resolution` 控制不再写入多余 degradation 记录
  - 请求 composer-only 能力时，会写入 runtime degradation 并在 context 中暴露 `limitedFields`

当前 D 阶段仍未完成的差距收敛为：

- `shadow` 在 WebGPU 下的正式能力边界仍需继续确认，当时尚未明确稳定的 `degraded` 子集
- `features.*.enabled` 虽已有配置骨架，但仍需继续承接真实门控语义
#### D 阶段增量推进记录（2026-04-17 Shadow）

当前代码已继续完成以下 D 阶段配套收口：

- `ShadowManager` 已不再把 WebGPU 视为整体 unsupported，而是基于 three 统一 renderer `shadowMap` 能力转为正式 native 支持
- 当前已验证 WebGPU 下统一支持：
  - 全局阴影开关
  - 阴影贴图类型
  - 主光源阴影状态
  - 对象级 `castShadow / receiveShadow`
  - 阴影质量与高级调参语义
- `shadow` 相关 diagnostics 语义随之收口：
  - WebGPU 正常阴影调用不再记为 degradation
  - 仅在 `feature-disabled` 或 renderer 未解析时继续记降级/不可用记录

当前 D 阶段仍未完成的差距收敛为：

- `features.environment / features.postprocessing / features.shadow` 仍需继续从“配置摘要”推进到“真实运行时门控”
- `environment` 与 `postprocessing` 在 WebGPU 下的正式能力边界仍需继续细化并与 diagnostics 完全对齐

#### D 阶段增量推进记录（2026-04-17 Feature Gate）

当前代码已继续完成以下 D 阶段配套收口：

- `EnvironmentManager` 已与 `PostProcessingManager` / `ShadowManager` 对齐到统一 feature gate 语义
- `environment` 在 `config.features.environment.enabled = false` 时，运行时接口现已统一表现为：
  - no-op
  - 保持状态不被意外改写
  - 写入 `feature-disabled` runtime degradation 记录
- `EngineModules` 已把 `environment` feature gate 显式传入模块构造，避免继续依赖分散的直接配置读取路径
- `CapabilityManager` / `EngineKernel` 已继续向上收口 feature gate 语义：
  - `capabilities.state.features` 现已显式包含 `feature:environment` / `feature:postprocessing` / `feature:shadow:disabled` 一类配置门控标记
  - `support:environment:*` / `support:postprocessing:*` / `support:shadow:*` 现已用于显式表达真实运行时支持状态
  - `engine.capabilities.hasFeature(...)` 不再只看 diagnostics 中的底层 feature 列表，而是正式经由 `CapabilityManager` 解释 feature gate 查询
  - bare feature 查询现已优先表达“真实运行时是否可用”，而 `feature:*` 继续表达“配置门控是否启用”
  - 这样 facade / kernel 侧的能力判断与 manager 侧真实门控、diagnostics 快照保持一致
- `EngineKernel` 已开始在 capability 读取和 diagnostics 快照前同步 manager support state，确保 `diagnostics.features` 与 `capabilities.state.features` 都能对齐到 `support:*` token
- `CapabilityManager` 已补齐独立契约测试，确保 probe / resolve / diagnostics projection 三条链路上的 feature gate 标记与 capability state 保持一致
- `CerebroEngine` facade 侧已补齐对应验证，确保业务方通过稳定门面读取 `capabilities.state.features` 与 `hasFeature(...)` 时也能得到与真实门控一致的结果
- `EngineKernel` 已补齐 WebGPU 组合能力边界测试，验证 `environment(degraded) / postprocessing(degraded) / shadow(native)` 组合下 capability、`hasFeature(...)` 与 diagnostics snapshot 的联动一致性
- `EngineKernel` 已补齐 WebGPU disabled 组合能力边界测试，验证 `environment(disabled + unsupported) / postprocessing(disabled + unsupported) / shadow(enabled + native)` 组合下 `feature:*:disabled`、`support:*:unsupported`、`featureConfig` 与 bare feature 查询的联动一致性
- `EngineKernel` 已开始补齐 WebGPU mixed 组合能力边界测试，验证 `environment(disabled + unsupported) / postprocessing(enabled + degraded) / shadow(enabled + native)` 组合下 `feature:*`、`support:*`、`featureConfig` 与 bare feature 查询的联动一致性
- `EngineKernel` 已继续补齐另一条反向 WebGPU mixed 组合能力边界测试，验证 `environment(enabled + degraded) / postprocessing(disabled + unsupported) / shadow(enabled + native)` 组合下 `feature:*`、`support:*`、`featureConfig` 与 bare feature 查询的联动一致性
- `EngineKernel` 已继续补齐一条 `shadow disabled` 的 WebGPU mixed 组合能力边界测试，验证 `environment(enabled + degraded) / postprocessing(enabled + degraded) / shadow(disabled + unsupported)` 组合下 `feature:*`、`support:*`、`featureConfig` 与 bare feature 查询的联动一致性
- `CerebroEngine` facade 已继续补齐 `support:*` token 的稳定门面测试，确保业务方通过 `engine.capabilities.state.features` 与 `engine.capabilities.hasFeature('support:*')` 读取时也能得到一致结果
- `CerebroEngine` facade 已补齐 WebGPU 组合矩阵测试，验证 `engine.environment.state.support`、`engine.postprocessing.state.support`、`engine.shadow.state.support` 与 `engine.capabilities.state.features`、`engine.capabilities.hasFeature(...)`、`engine.diagnostics.getSnapshot().features` 在同一组合下保持一致
- `CerebroEngine` facade 已补齐 WebGPU disabled 组合矩阵测试，验证 `engine.environment.state.support`、`engine.postprocessing.state.support`、`engine.shadow.state.support` 与 `engine.capabilities.state.features`、`engine.capabilities.hasFeature(...)`、`engine.diagnostics.getSnapshot().featureConfig / features` 在 disabled 组合下保持一致
- `CerebroEngine` facade 已开始补齐 WebGPU mixed 组合矩阵测试，验证 `engine.environment.state.support`、`engine.postprocessing.state.support`、`engine.shadow.state.support` 与 `engine.capabilities.state.features`、`engine.capabilities.hasFeature(...)`、`engine.diagnostics.getSnapshot().featureConfig / features` 在 mixed 组合下保持一致
- `CerebroEngine` facade 已继续补齐另一条反向 WebGPU mixed 组合矩阵测试，验证 `engine.environment.state.support`、`engine.postprocessing.state.support`、`engine.shadow.state.support` 与 `engine.capabilities.state.features`、`engine.capabilities.hasFeature(...)`、`engine.diagnostics.getSnapshot().featureConfig / features` 在反向 mixed 组合下保持一致
- `CerebroEngine` facade 已继续补齐一条 `shadow disabled` 的 WebGPU mixed 组合矩阵测试，验证 `engine.environment.state.support`、`engine.postprocessing.state.support`、`engine.shadow.state.support` 与 `engine.capabilities.state.features`、`engine.capabilities.hasFeature(...)`、`engine.diagnostics.getSnapshot().featureConfig / features` 在 `shadow disabled` mixed 组合下保持一致
- `EngineKernel` 与 `CerebroEngine` facade 已继续补齐余下三种 WebGPU feature gate 组合，当前 `environment / postprocessing / shadow` 三个开关的 `2^3 = 8` 种组合，已在 kernel / facade 两侧完整覆盖 capability、bare feature、`support:*` 与 diagnostics 对齐验证

当前 D 阶段仍未完成的差距收敛为：

- `features.*.enabled` 的 WebGPU 八种开关矩阵虽已在 capability / kernel / facade 层补齐，但仍需继续向 manager 运行时动作层扩展，更细化验证 feature-disabled / degraded 场景下的 no-op、状态保持与 degradation 记录边界
- `environment / postprocessing` 在 WebGPU 下的正式能力边界仍需继续文档化、细化并与 diagnostics 对齐

#### D 阶段增量推进记录（2026-04-24 Environment Runtime Boundary）

当前代码已继续完成以下 D 阶段配套收口：

- `EnvironmentManager` 的 WebGPU `degraded` runtime degradation 语义已继续收紧到“仅在真实发生能力受限时写入”
- 当前已明确收口：
  - `setEnvironmentMapFromURL(...)` 在 WebGPU / unresolved backend 下走无 PMREM 的直通环境贴图路径时，继续写入 `degraded` runtime degradation
  - `setBackgroundColor(...)`
  - `setBackgroundMapFromURL(...)`
  - `setBackgroundIntensity(...)`
  - `setEnvironmentIntensity(...)`
  - `setBackgroundRotationDegrees(...)`
  - `setEnvironmentRotationDegrees(...)`
  - 上述已纳入 WebGPU `degraded` 子集的动作，不再因为“后端整体为 degraded”而额外写入多余 runtime degradation
- `EnvironmentManager` 测试已继续补齐 manager 运行时边界验证：
  - WebGPU `degraded` 下背景贴图与强度 / 旋转调节会正常生效
  - 不会因为这些已支持动作而产生额外 runtime degradation

当前 D 阶段仍未完成的差距收敛为：

- `postprocessing` 在 WebGPU 下的正式能力边界仍需继续文档化、细化并与 diagnostics 对齐，进一步明确 composer-only 受限子集与稳定 output/resolution 子集
- manager 运行时动作层仍可继续扩展更多 no-op / state-retention 验证，尤其是 `postprocessing` 与后续潜在的 backend fallback feature gate

#### D 阶段增量推进记录（2026-04-24 PostProcessing Runtime Boundary）

当前代码已继续完成以下 D 阶段配套收口：

- `PostProcessingManager` 的 WebGPU `degraded` 运行时边界已进一步显式化：
  - `passOrder`
  - `outlineScope`
  - 以上与 `bloom / outline / FXAA` 一样，正式归入 composer-only 受限子集，不再在 WebGPU `degraded` 快照里伪装成已生效状态
- `PostProcessingManager` 在 WebGPU `degraded` 下的 runtime limited 字段集合已继续补齐：
  - `passOrder`
  - `outlineScope`
  - diagnostics 现在会把这两类 composer-only 受限动作显式写入 `limitedFields`
- `PostProcessingManager` degradation 去重签名已继续细化到包含 context：
  - 避免不同 runtime 受限动作因为共用 `state-update` action 被误合并
  - 使 `passOrder` 与 `outlineScope` 等不同受限动作都能各自留下独立 diagnostics 记录
- `PostProcessingManager` 测试已继续补齐 manager 运行时边界验证：
  - WebGPU `degraded` 下请求 `bloom-before-outline`
  - WebGPU `degraded` 下请求 `selection-only` outline scope
  - 状态会回落到当前可用边界，且 diagnostics 会分别暴露对应 `limitedFields`
- `EngineKernel` 与 `CerebroEngine` facade 已继续补齐上层契约验证：
  - WebGPU `degraded` 下 `postprocessing.state` 不再对外暴露 composer-only `passOrder / outlineScope` 的伪生效状态
  - 同时保留 `outputStyle / toneMapping / resolution` 这类 stable subset 状态，确保上层门面与 manager runtime boundary 对齐

当前 D 阶段仍未完成的差距收敛为：

- `postprocessing` 的 WebGPU 正式能力边界虽已继续收紧，但仍需把 remaining stable subset 与禁用子集进一步系统化文档化
- manager 运行时动作层仍可继续扩展更多 state retention / diagnostics 去噪测试，尤其是 facade 与 kernel 侧对这些 runtime boundary 的联动覆盖
#### D 阶段增量推进记录（2026-04-24 PostProcessing Unknown Backend Boundary）

当前代码已继续完成以下 D 阶段配套收口：

- `PostProcessingManager` 在 `unknown` backend 下的 `unsupported` 运行时边界已收紧为真正的 neutral / no-op 语义
  - 不再只回落 `enabled = false`
  - 现在会整体回落到中性默认快照，避免 backend 未解析时继续对外暴露伪生效的 output / resolution / composer-only 状态
- `PostProcessingManager` 默认状态已统一抽成单一工厂，避免初始状态与 unsupported 回落状态出现双份默认值来源
- `PostProcessingManager` 在 unknown backend 下的 runtime degradation 语义已继续细化
  - preset / output / resolution 等动作在 backend 未解析时会显式写入 `unsupported` degradation
  - `limitedFields` 会覆盖未实际生效的稳定字段，而不再只覆盖 composer-only 子集
- `EngineKernel` 与 `CerebroEngine` facade 已补齐对应联动验证
  - unknown backend 下 `postprocessing.state` 保持 neutral
  - bare feature 查询 `hasFeature('postprocessing')` 返回 `false`
  - `support:postprocessing:unsupported` 与 diagnostics snapshot 保持一致

当前验证结论：

- `pnpm --filter @cerebro3d/core exec vitest run tests/post-processing-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/cerebro-engine.test.ts` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`132` 个测试全部通过

当前 D 阶段仍未完成的差距收敛为：

- `postprocessing` 的 stable subset / disabled subset / unsupported subset 仍需进一步整理成统一对外约束说明
- `environment / postprocessing / shadow` 三个 manager 仍可继续沿 runtime state-retention 与 diagnostics 去噪边界补齐 backend 切换与 future fallback 场景
#### D 阶段增量推进记录（2026-04-24 Unresolved Backend Managed Boundary）

当前代码已继续完成以下 D 阶段配套收口：

- 已补齐 unresolved backend 下三类 managed feature 的混合边界联动：
  - `environment = degraded`
  - `postprocessing = unsupported`
  - `shadow = unsupported`
- `EnvironmentManager` 已补齐 manager 层运行时验证
  - backend 未解析时，背景图、环境图与强度/旋转等稳定动作仍可生效
  - `environmentMap` 继续走 direct texture path
  - runtime degradation 仅在真实受限的 `setEnvironmentMapFromURL(...)` 上记录
- `EngineKernel` 与 `CerebroEngine` facade 已补齐 unresolved backend 上层契约验证
  - bare feature 查询、`support:*` token 与 diagnostics snapshot 已保持一致
  - 其中 `environment` 继续表达可用 degraded 子集，`postprocessing / shadow` 保持 unsupported/no-op 语义

当前验证结论：

- `pnpm --filter @cerebro3d/core exec vitest run tests/environment-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/cerebro-engine.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`135` 个测试全部通过

当前 D 阶段仍未完成的差距收敛为：

- `environment / postprocessing / shadow` 在 `native / degraded / unsupported` 三类边界上的稳定子集仍需整理成统一对外约束说明
- backend 解析中途切换、future fallback 与 runtime diagnostics 去噪边界仍可继续补齐
#### D 阶段增量推进记录（2026-04-24 Shadow Unknown Backend Boundary）

当前代码已继续完成以下 D 阶段配套收口：

- `ShadowManager` 在 `unknown` backend 下的 `unsupported` 运行时边界已继续收紧为统一 no-op 语义
- 之前对象级 `cast/receive` 操作已是 no-op，本轮继续补齐全局调参 no-op 约束：
  - `setQuality(...)`
  - `setBias(...)`
  - `setNormalBias(...)`
  - `setCoverage(...)`
  - `setMaxDistance(...)`
- 这样在 shadow-capable renderer 尚未解析完成时，不会继续对外暴露伪生效的阴影全局调参状态
- `ShadowManager` 已补齐 manager 层 unknown backend 验证
  - 状态会保持默认中性值
  - runtime diagnostics 继续记录 `unsupported` degradation

当前验证结论：

- `pnpm --filter @cerebro3d/core exec vitest run tests/shadow-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts tests/cerebro-engine.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`136` 个测试全部通过

当前 D 阶段仍未完成的差距收敛为：

- `environment / postprocessing / shadow` 在 `native / degraded / unsupported` 三类边界上的稳定子集仍需整理成统一对外约束说明
- backend 解析中途切换、future fallback 与 runtime diagnostics 去噪边界仍可继续补齐
#### D 阶段统一运行时边界矩阵（2026-04-24）

当前 `environment / postprocessing / shadow` 三类 managed feature 已可整理为统一运行时边界：

- `environment`
  - `native`
    - `webgl` 下背景图、环境图、PMREM、强度、旋转等语义全部按稳定路径生效
  - `degraded`
    - `webgpu / unknown` 下保留背景图、环境图、强度、旋转等稳定子集
    - `environmentMap` 继续走 direct texture path
    - `PMREM` 不可用
  - `unsupported`
    - 当前仅在 `feature-disabled` 下出现

- `postprocessing`
  - `native`
    - `webgl` 下 composer 与 output / resolution 全部按稳定路径生效
  - `degraded`
    - `webgpu` 下仅保留 `output / resolution` 稳定子集
    - composer-only 子集统一回落到 neutral：
      - `passOrder = 'outline-before-bloom'`
      - `outlineScope = 'all'`
      - `bloom / outline / FXAA` 相关状态保持关闭
  - `unsupported`
    - `unknown backend` 与 `feature-disabled` 下统一回落到 neutral 默认快照

- `shadow`
  - `native`
    - `webgl / webgpu` 下只要 active renderer 暴露稳定 `shadowMap` 能力，即按稳定路径生效
  - `degraded`
    - 当前无正式 degraded 子集
  - `unsupported`
    - `unknown backend` 与 `feature-disabled` 下统一保持 neutral 默认状态
    - 对象级与全局调参统一 no-op

当前已明确的阶段目标：

- `manager / kernel / facade / diagnostics` 四层都应继续对齐到这张边界矩阵
- D 阶段剩余重点已收口到：
  - backend 解析中途切换
  - future fallback
  - diagnostics 去噪 / 去重一致性
#### D 阶段增量推进记录（2026-04-24 Capability Transition Semantics）

当前代码已继续完成以下 D 阶段配套收口：

- `CapabilityManager` 已补齐 managed support 从 unresolved probe state 过渡到 resolved backend 的状态迁移测试
- 当前已明确保证：
  - unresolved 阶段写入的 `support:*` 标记会参与 bare feature 语义判断
  - backend 解析完成后，新的 managed support 会覆盖旧 support 状态
  - 旧的 `support:*:unsupported` 标记不会在 capability state / diagnostics 投影中残留
- 这意味着当前 `CapabilityManager` 已可稳定承接：
  - `unknown -> webgpu`
  - 先 mixed support，再 resolve，再二次 support sync
  - bare feature / `support:*` / diagnostics state 三者联动切换

当前验证结论：

- `pnpm --filter @cerebro3d/core exec vitest run tests/capability-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts tests/cerebro-engine.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`137` 个测试全部通过

当前 D 阶段仍未完成的差距收敛为：

- backend 解析中途切换语义仍需继续向更贴近真实启动链路的 `RenderBackendManager + EngineKernel` 联动场景推进
- future fallback 与 runtime diagnostics 去噪边界仍可继续补齐
#### D 阶段增量推进记录（2026-04-24 Managed Support Cleanup Semantics）

当前代码已继续完成以下 D 阶段配套收口：

- 已补齐 resolved renderer backend 在 `dispose()` 后的 managed support 清理语义
- `CapabilityManager` 新增统一清理入口，用于在 renderer backend 已失效时移除旧的 `support:*` 状态
- `RenderBackendManager.dispose()` 现在会先清理 managed support，再把 diagnostics 回落到 probe-only 状态

当前已明确保证：

- backend dispose 后不会在 diagnostics snapshot 中残留旧的
  - `support:environment:*`
  - `support:postprocessing:*`
  - `support:shadow:*`
- dispose 后 diagnostics 会回到
  - `backend = 'unknown'`
  - 保留 probe features
  - 清空 resolved runtime backend features
  - 清空 managed runtime support markers

当前验证结论：

- `pnpm --filter @cerebro3d/core exec vitest run tests/capability-manager.test.ts tests/render-backend-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts tests/cerebro-engine.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`138` 个测试全部通过

当前 D 阶段仍未完成的差距收敛为：

- backend 解析 / 回退 / dispose 三段链路仍需继续整理成统一状态机说明
- future fallback 与 runtime diagnostics 去噪边界仍可继续补齐
#### D 阶段增量推进记录（2026-04-24 Backend Lifecycle State Machine）

当前代码已继续完成以下 D 阶段配套收口：

- 已补齐 `RenderBackendManager` 的 `dispose -> re-init` 生命周期回归测试。
- 当前已明确保证：
  - `dispose()` 会先清空 managed support，再让 diagnostics 回落到 `backend = unknown` 的 probe-only 状态。
  - 后续再次 `init()` 时，runtime feature 与 `support:*` token 都会按新的 resolved backend 快照重建，不会串留上一次运行的旧状态。
  - 这意味着 backend 生命周期现在至少可以稳定表达为：`probe -> resolved -> disposed -> re-init`。
- 已补齐 `EngineKernel` 联动回归测试：
  - 当 manager 层 `support` 从 unresolved / unsupported 切换到 resolved runtime state 时，
  - 下一次 `getCapabilityState()` 与 `getDiagnosticsSnapshot()` 会同步刷新，
  - 旧 `support:*` token 不会继续残留在 capability state / diagnostics snapshot 中。

当前 D 阶段已进一步明确的统一状态机语义：

- `probe`
  - 只保留环境探测 capability 与 `feature:*` 配置门控标记。
- `resolved`
  - resolved backend runtime features 进入 capability state；
  - `EngineKernel.syncManagedCapabilityDiagnostics()` 再把 manager support 投影为 `support:*`。
- `disposed`
  - managed support 必须先清空；
  - diagnostics 必须回落到 probe-only snapshot；
  - 不允许残留旧 resolved backend runtime features。
- `re-init`
  - 必须完全基于新一轮 runtime info 与 manager support 重建 capability / diagnostics；
  - 不允许复用上一次运行残留的 `support:*` 或旧 runtime feature token。

当前验证结论：

- `pnpm --filter @cerebro3d/core exec vitest run tests/render-backend-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`139` 个测试全部通过

当前 D 阶段仍未完成的差距收敛为：

- `future fallback` 相关 secondary fallback / restart diagnostics 边界仍需继续补齐
- backend lifecycle state machine 仍需继续整理成更正式的开发规范说明，避免规则只散落在测试与交接文档中
#### D 阶段增量推进记录（2026-04-24 Fallback Diagnostics Denoise）

当前代码已继续完成以下 D 阶段配套收口：

- `DiagnosticsManager.recordDegradation()` 现已增加连续同签名 degradation 去重语义。
- 当前规则明确为：
  - 如果相邻 degradation 的 `module / target / kind / backend / reason / phase / context` 完全一致，则后一条不再重复写入；
  - 生命周期事件 `recordEvent()` 继续完整保留，不做这类去重。
- 已补齐对应验证：
  - `tests/diagnostics-manager.test.ts` 验证 diagnostics 层连续重复 degradation 只保留一条，但事件仍保留；
  - `tests/render-backend-manager.test.ts` 验证 auto fallback 在 `dispose -> re-init` 周期里，即使重复命中同一个 fallback，`recentEvents` 仍保留两次 `rendererFallbackApplied`，而 `recentDegradations` 中的 fallback degradation 只保留一条。

当前 D 阶段已进一步明确的 diagnostics 约束：

- `recentEvents`
  - 负责保留真实生命周期时序。
- `recentDegradations`
  - 负责保留对外更可读的降级摘要轨迹；
  - 连续完全相同的 degradation 不再重复堆叠。
- 这样 backend restart / fallback 相关排查时：
  - 要看“发生了几次”应优先读取事件；
  - 要看“当前有哪些有效降级轨迹”应优先读取 degradation 摘要。

当前验证结论：

- `pnpm --filter @cerebro3d/core exec vitest run tests/diagnostics-manager.test.ts tests/render-backend-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`142` 个测试全部通过

当前 D 阶段仍未完成的差距收敛为：

- `secondary fallback / future fallback` 的更多生命周期切换场景仍需继续补齐
- diagnostics 去噪规则已初步成型，但仍需继续确认是否还有其他 runtime degradation 需要按相同思路收口，而不误吞真实生命周期事件
#### D 阶段增量推进记录（2026-04-24 Secondary Init Failure Fallback）

当前代码已继续完成以下 D 阶段配套收口：

- `RenderBackendManager` 已从“仅 capability/selection 阶段 fallback”推进到“`auto` 模式下 backend `init()` 失败后的 secondary fallback”。
- 当前规则已明确为：
  - `renderer.backend = 'auto'` 时，如果主选 backend 初始化失败，且另一后端仍被 capability probe 判定为可用，则允许自动回退。
  - `renderer.backend = 'webgl' | 'webgpu'` 的显式请求仍保持失败即失败，不自动切换到其他 backend。
- 当前已新增 selection reason：
  - `auto-fallback-webgpu-when-webgl-init-failed`
  - `auto-fallback-webgl-when-webgpu-init-failed`
- fallback reason 已进一步结构化：
  - 会明确记录失败 backend、回退 backend 与原始初始化错误消息。

当前 D 阶段已进一步明确的 fallback 约束：

- 选择阶段 fallback
  - 仍负责 capability probe 后的首轮 backend 选择回退。
- 初始化阶段 secondary fallback
  - 负责 `auto` 模式下主选 backend 在 `init()` 时失败后的恢复路径。
- 显式请求语义
  - 继续遵守“explicit request 不说谎”的原则；
  - 显式 backend 初始化失败时直接抛错，不伪造 fallback 成功。

当前验证结论：

- `tests/render-backend-manager.test.ts` 已补：
  - `auto` 下 `webgl init failed -> webgpu fallback`
  - 显式 `webgl init failed -> no fallback`
- `pnpm --filter @cerebro3d/core exec vitest run tests/render-backend-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`144` 个测试全部通过

当前 D 阶段仍未完成的差距收敛为：

- secondary fallback 目前主要覆盖 `RenderBackendManager`，仍可继续向 `EngineKernel` / facade diagnostics 联动场景扩展
- “已恢复的 init failure” 在 diagnostics error / event / degradation 三条通道中的更细粒度 recovered 语义仍可继续收口
#### D 阶段增量推进记录（2026-04-24 Secondary Fallback Kernel Facade Alignment）

当前代码已继续完成以下 D 阶段配套收口：

- secondary init-failure fallback 已从 `RenderBackendManager` 继续扩展到 `EngineKernel` / `CerebroEngine` 外部可见性验证。
- 当前已明确保证：
  - `EngineKernel.getCapabilityState()` 会稳定暴露 secondary fallback 的
    - `selectionMode`
    - `selectionReason`
    - `fallbackApplied`
    - `fallbackReason`
  - `EngineKernel.getDiagnosticsSnapshot()` 不会在 kernel 投影层丢失这组 fallback 摘要。
  - `CerebroEngine` facade 侧通过
    - `engine.capabilities.state.summary`
    - `engine.diagnostics.getSnapshot()`
    也能读到同一组 secondary fallback 语义。
- facade 侧 diagnostics 三条通道已补齐验证：
  - `recentDegradations` 中的 renderer fallback 摘要
  - `recentEvents` 中的 `rendererFallbackApplied`
  - `recentErrors` 中的初始失败 backend 错误记录

当前 D 阶段已进一步明确的上层契约：

- manager 层负责决定 secondary fallback 是否发生以及 fallback reason 的构造。
- kernel 层负责把 fallback summary 与 runtime support 一起投影为稳定 capability / diagnostics。
- facade 层不得丢失 fallback summary、event、degradation、error 四类关键诊断线索。

当前验证结论：

- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts tests/cerebro-engine.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`146` 个测试全部通过

当前 D 阶段仍未完成的差距收敛为：

- recovered init failure 的更细粒度 diagnostics 语义仍可继续收口，例如“失败已恢复”的标识方式
- secondary fallback 与 managed support 切换同时出现时的真实启动链路联动验证仍可继续补齐
#### D 阶段增量推进记录（2026-04-27 Recovered Init Failure Diagnostics）

当前代码已继续完成以下 D 阶段配套收口：

- 已补 `DiagnosticsManager.markMostRecentErrorRecovered(...)`，用于在 secondary fallback 成功后，把最近匹配的一条 backend init failure 错误标记为 recovered。
- 已补 `rendererInitFailureRecovered` 事件，用于在 secondary fallback 成功后显式记录“初始化失败已被回退恢复”的时序信号。
- `CerebroErrorPayload` 当前已增加：
  - `recovered`
  - `recoveredBy`
  - `recoveryReason`
- 当前规则已明确为：
  - backend 初始化失败时仍保留原始错误；
  - 若后续 `RenderBackendManager` 通过 secondary fallback 恢复成功，则对应 init error 会被标记为“失败已恢复”，而不是被静默移除。

当前 D 阶段已进一步明确的 diagnostics 约束：

- `recentErrors`
  - 负责表达“失败是否发生过”以及“是否后来被恢复接住”。
- `recentEvents`
  - 负责表达生命周期事件时序，例如 `rendererFallbackApplied` 与 `rendererInitFailureRecovered` 是否真的发生。
- `recentDegradations`
  - 负责表达更稳定的 fallback / degradation 摘要。

当前验证结论：

- `tests/diagnostics-manager.test.ts` 已补 recovered error 标记验证
- `tests/render-backend-manager.test.ts` 已补 recovered event 验证
- `tests/engine-kernel.test.ts` 已补 secondary init-failure fallback 下 managed support token 对齐验证
- `tests/cerebro-engine.test.ts` 已补 facade diagnostics 对 recovered event 的可见性验证
- `tests/engine-kernel.test.ts` 已补 “recovered fallback diagnostics + managed support 刷新” 联动验证，确认 support token 后续刷新不会覆盖 recovered event / recovered error。
- `tests/cerebro-engine.test.ts` 已补 facade 动态读取路径上的 “recovered fallback diagnostics + managed support 刷新” 联动验证，确认上层门面 getter 不会引入 recovered diagnostics 语义漂移。
- `tests/event-bus.test.ts` 与 `tests/engine-kernel.test.ts` 已补 recovered 语义边界验证，明确 listener error isolation 与 cleanup fallback 不属于 recovered failure。
- `RenderBackendManager` 当前已把 renderer fallback 的稳定摘要上下文补齐为：
  - `recoveredInitFailure`
  - `failedBackend`
  - `fallbackBackend`
  从而在不新增 degradation kind 的前提下，让 `recentDegradations` 能稳定区分“探测回退”和“初始化失败已恢复回退”。
- `tests/diagnostics-manager.test.ts` 已补签名级验证，确认当前 `fallback + context` 已足以把“探测回退”和“已恢复回退”保留成两条独立 degradation 摘要。
- 基于当前实现与测试覆盖，D 阶段现阶段结论是：暂不新增 recovered degradation kind，先维持 `fallback + context` 方案。
- 已补 recovered restart 回归验证：
  - `tests/render-backend-manager.test.ts` 现已覆盖重复发生 init-failure recovered fallback 的 restart 周期；
  - 当前已明确保证 `recentEvents / recentDegradations / recentErrors` 三条诊断通道在该场景下的职责边界仍然稳定。
- `tests/diagnostics-manager.test.ts` 现已补“多条匹配错误时只标记最近一条 recovered”验证，进一步固定 `markMostRecentErrorRecovered(...)` 的最近匹配语义。
- 已补 future-fallback 负向边界验证：
  - `tests/render-backend-manager.test.ts` 现已覆盖 `auto` 解析到 `webgpu` 且 `webgpu.init()` 失败、同时不存在可用替代 backend 的场景；
  - 当前已明确保证这类失败不会被错误投影成 fallback / recovered diagnostics。
- 已继续把上述负向边界扩到 manager 之上的读取层：
  - `tests/engine-kernel.test.ts` 现已覆盖 unrecovered init failure 与 unresolved support sync 同时出现时的负向边界；
  - `tests/cerebro-engine.test.ts` 现已覆盖 facade 读取同一场景时不得伪造 fallback / recovered diagnostics；
  - 当前已明确保证：即使后续继续同步 `support:*` token，也必须继续直接暴露原始 `WebGPU` init failure。
- 已把当前稳定下来的 D 阶段约束正式沉淀到标准文档：
  - `docs/zh/standards/cerebro3d-sdk-development-guidelines.md`
  - `docs/zh/standards/cerebro3d-error-diagnostics-guidelines.md`
  - `docs/zh/standards/README.md`
- 当前正式规范已明确覆盖：
  - backend lifecycle state machine（`probe / resolved / disposed / re-init`）
  - explicit backend 与 `auto` fallback 契约
  - `recentEvents / recentErrors / recentDegradations` 职责边界
  - recovered failure 的适用范围与 fallback 摘要最小上下文字段
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`156` 个测试全部通过

本轮横向排查结论：

- 已继续排查 `ModelLoaderManager`、`TextureManager`、`EnvironmentManager`、`PostProcessingManager`、`ShadowManager`、`RenderLoopManager`、`AssetCacheManager` 等运行期模块的错误路径。
- 结合已补过边界验证的 `EventBus` listener error isolation 与 `EngineKernel` cleanup fallback，当前尚未发现第二类“原始失败后来被另一条成功路径真正接住”的 runtime recovery 场景。
- 因而当前 recovered diagnostics 契约已可以进一步收敛为：
  - 仅适用于 renderer secondary init-failure fallback；
  - 仅在“原始失败发生过”且“后来被另一条成功路径真正接住”同时成立时才复用。
- 其他模块当前仍主要属于：
  - failure-only
  - degradation / unsupported
  - isolation
  - cleanup fallback

当前 D 阶段结论可进一步收敛为：

- D 阶段主线能力、关键正向路径、关键负向边界与正式规范当前都已基本到位，可视为主线完成
- 如后续继续停留在 D 线，重点已从“补主功能”转为“维护既有契约、避免 backend lifecycle / fallback / recovered 语义回归”
- 如果后续新增新的 runtime recovery 主线，需要按当前 recovered 定义判断是否沿用同样的 diagnostics 契约
- 如果后续平台侧出现必须按 degradation kind 单独分桶 recovered fallback 的需求，再回头评估是否需要把当前 `fallback + context` 升级成单独 kind
