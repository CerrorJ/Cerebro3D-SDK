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
- `auto` 策略下的更完整 fallback 语义、降级事件和降级摘要仍未形成完整模型
- 双后端场景下的 `feature` 配置骨架尚未建立

下次开始节点建议：

- 从 `D4` 后续配套节点继续，优先补齐 WebGPU 下 `environment / postprocessing / shadow` 的正式能力边界
- 收口 `fallback` 策略与 diagnostics 降级记录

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

当前 D 阶段仍未完成的差距收敛为：

- WebGPU 下 `environment / postprocessing / shadow` 的正式能力实现仍未完成，当前仍以显式能力边界和保守降级为主
- 最小 `feature` 配置骨架虽然已经建立，但尚未全面承接真实能力门控与灰度语义
- “最近降级记录摘要”仍未形成独立缓冲区模型，当前主要通过结构化 capability summary 与事件记录承接
