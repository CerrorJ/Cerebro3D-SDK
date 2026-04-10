# Cerebro3D-SDK 技术交接文档

## 1. 文档定位

本文档面向以下读者：

- 新加入项目、需要快速理解 SDK 全貌的开发人员
- 需要在现有能力基础上继续迭代的核心研发
- 需要做问题排查、稳定性治理、接入支持的平台研发

本文档的目标不是替代源码，而是提供一份“读完就知道系统怎么组织、怎么启动、怎么扩展、哪里容易出问题”的完整技术交接材料。

本文档基于当前仓库真实代码现状编写，优先描述“已经落地的实现”，而不是只描述规划中的理想状态。

## 2. 一句话概述

`Cerebro3D-SDK` 当前是一个基于 Three.js 的业务向 3D SDK 核心包，已经完成：

- facade-only 对外入口收敛
- 类型化事件系统
- 生命周期与诊断底座
- 资源、交互、选择、材质、纹理、环境能力闭环
- 时间、动画、阴影、后处理、gizmo 能力闭环
- 基于 `playground` 的持续 dogfood

当前真实运行后端仍是 `WebGL`，但引擎入口已经异步化，并为后续阶段 D 的双后端架构预留了演进路径。

## 3. 产品定位与设计理念

### 3.1 面向对象

这个 SDK 不是给 Three.js 专家直接裸用的工具层，而是给业务研发团队、平台团队和不熟悉 3D 底层细节的应用开发者使用的统一能力层。

### 3.2 核心设计理念

- facade-only：业务侧只面对 `CerebroEngine` 的稳定子门面，不直接依赖内部 manager
- 业务语义优先：对外暴露的是“加载模型”“切换环境”“播放动画”“应用视觉风格”这类语义，而不是直接暴露底层 three 对象
- 模块化装配：内部按 manager 分层协作，便于逐步替换、增强和接入新能力
- 生命周期明确：所有核心模块通过统一生命周期管理器进入 `register / init / start / dispose`
- 诊断优先：错误码、事件、运行快照统一收口，出现问题可以定位
- 可演进：当前先稳住 WebGL 链路，后续再进入双后端与 WebGPU 演进

### 3.3 明确不做什么

- 不回到旧的顶层平铺兼容 API
- 不把 `WebGLRenderer`、`Object3D`、`AnimationMixer`、`EffectComposer` 作为主业务 API 直接暴露
- 不让各模块自行分散管理 DOM 输入、资源生命周期和异常格式

## 4. 当前实现状态

按现有任务规划与验收口径：

- 阶段 A：已完成
- 阶段 B：已完成
- 阶段 C：已完成
- 阶段 D：已规划，尚未正式落地双后端抽象

需要特别说明的“代码现状”：

- `CerebroEngine.create(...)` 已经是异步工厂
- 当前 renderer 仍然是 `WebGLRenderer`
- `engine.capabilities.state.backend` 当前实际返回的是 `'webgl' | 'unknown'`
- 阶段 D 所需的 `CapabilityManager / RenderBackendManager / WebGPUBackend` 还没有落地

## 5. 仓库与目录结构

仓库是 monorepo：

```text
.
├── apps/
│   └── playground/              # 接入验证与 dogfood
├── docs/                        # 架构、规划、规范、交接文档
├── packages/
│   └── core/                    # SDK 核心包
├── scripts/                     # 仓库级辅助脚本
├── package.json
└── pnpm-workspace.yaml
```

核心代码位于：

- [packages/core/src/index.ts](../../packages/core/src/index.ts)
- [packages/core/src/core/CerebroEngine.ts](../../packages/core/src/core/CerebroEngine.ts)
- [packages/core/src/core/EngineKernel.ts](../../packages/core/src/core/EngineKernel.ts)
- [packages/core/src/core/EngineModules.ts](../../packages/core/src/core/EngineModules.ts)

核心测试位于：

- [packages/core/tests](../../packages/core/tests)

中文规划与标准文档位于：

- [docs/zh/README.md](./README.md)

### 5.1 核心源码目录索引

为了方便快速定位，当前 `packages/core/src` 可以按职责粗分为下面这些区域：

- `core/`：引擎入口、内核协调、facade 类型、上下文与常量
- `config/`：配置默认值、配置类型、配置管理
- `diagnostics/`：错误、错误码、日志、运行诊断快照
- `events/`：事件总线、类型化事件映射
- `lifecycle/`：统一生命周期协议与管理器
- `render/`：renderer、render loop、viewport、渲染接口定义
- `scene/`：scene、object、bounds、transform
- `camera/`：camera 与自动聚焦
- `controls/`：轨道控制
- `assets/`：模型加载、资源缓存、共享资源保护
- `environment/`：背景、环境贴图、HDRI、PMREM
- `interaction/`：拾取与 selection
- `highlight/`：hover / selection 高亮
- `gizmo/`：变换控件
- `materials/`：材质覆盖分层
- `textures/`：纹理覆盖与缓存
- `animation/`：动画注册、播放、过渡、序列
- `shadow/`：阴影语义与对象级阴影控制
- `postprocessing/`：后处理组合与语义恢复
- `helpers/`：网格、坐标轴等辅助对象
- `lighting/`：基础灯光与阴影主灯协作

## 6. 系统总体架构

### 6.1 架构分层

```mermaid
flowchart TD
    A["Business / Playground"] --> B["CerebroEngine (Facade Only)"]
    B --> C["EngineKernel"]
    C --> D["EngineContext"]
    C --> E["LifecycleManager"]
    C --> F["EngineModules"]

    D --> G["ConfigManager"]
    D --> H["EventBus"]
    D --> I["DiagnosticsManager"]

    F --> J["Scene / Camera / Controls / Render"]
    F --> K["Object / Bounds / Transform"]
    F --> L["Assets / Material / Texture / Environment"]
    F --> M["Interaction / Selection / Highlight / Gizmo"]
    F --> N["Time / Animation"]
    F --> O["Shadow / PostProcessing / Helpers / Lighting"]
```

### 6.2 各层职责

#### `CerebroEngine`

职责：

- 作为业务侧唯一主入口
- 暴露稳定子门面
- 隐藏内部 manager 结构
- 统一提供 `create()`、`dispose()`、`state`、`version`

对应文件：

- [packages/core/src/core/CerebroEngine.ts](../../packages/core/src/core/CerebroEngine.ts)

#### `EngineKernel`

职责：

- 作为内部协调核心
- 创建配置、诊断、事件、上下文
- 装配全部 manager
- 调度生命周期
- 承接 facade 调用并桥接到内部模块
- 维护引擎主状态机和已加载模型集合

对应文件：

- [packages/core/src/core/EngineKernel.ts](../../packages/core/src/core/EngineKernel.ts)

#### `EngineContext`

职责：

- 在 manager 之间传递共享基础设施
- 当前包含：
  - 容器 `container`
  - 配置 `configManager`
  - 事件总线 `eventBus`
  - 诊断 `diagnosticsManager`

对应文件：

- [packages/core/src/core/EngineContext.ts](../../packages/core/src/core/EngineContext.ts)

#### `EngineModules`

职责：

- 统一创建模块实例
- 明确依赖注入顺序
- 统一注册到生命周期管理器

对应文件：

- [packages/core/src/core/EngineModules.ts](../../packages/core/src/core/EngineModules.ts)

### 6.3 模块依赖与协作边界

为了保证系统能继续稳定演进，新增代码时需要默认遵守下面这些边界：

- facade 不直接依赖 three 细节，只调用 `EngineKernel` 暴露的稳定桥接方法
- `EngineKernel` 负责跨领域编排，但不承接复杂底层算法；复杂逻辑应下沉到具体 manager
- manager 优先依赖 `EngineContext`、事件系统和明确注入的上游模块，不做隐式全局访问
- manager 之间优先通过事件协作，只有在“强同步、强一致、强性能”场景下才直接互调
- 运行态状态尽量由单一 manager 持有，其他模块消费快照或事件，不重复缓存同一份真值
- 所有对外业务语义都应先思考归属到哪个 facade，而不是继续往 `engine` 顶层平铺

可以把当前系统理解成“外部看 facade，内部看 kernel 编排，领域内看 manager 自治，横向协作看 event bus”。

### 6.4 实际模块装配与生命周期注册顺序

当前系统真正的模块创建与注册顺序定义在：

- [packages/core/src/core/EngineModules.ts](../../packages/core/src/core/EngineModules.ts)

创建期核心装配顺序可以概括为：

1. 基础底座：`TimeManager`、`AssetCacheManager`、`SceneManager`
2. 渲染主链路：`RendererManager`、`CameraManager`、`ControlsManager`
3. 场景对象链路：`ObjectManager`、`LightingManager`
4. 视觉语义链路：`MaterialManager`、`SelectionManager`、`HighlightManager`、`TextureManager`
5. 渲染增强链路：`PostProcessingManager`
6. 业务能力补齐：`AnimationManager`、`BoundsManager`、`CameraFitManager`、`EnvironmentManager`、`GizmoManager`、`InteractionManager`、`ModelLoaderManager`、`ShadowManager`、`TransformManager`、`ViewportManager`、`HelperManager`

生命周期注册顺序则是：

1. `time`
2. `assetCache`
3. `scene`
4. `transform`
5. `renderer`
6. `postProcessing`
7. `viewport`
8. `camera`
9. `controls`
10. `environment`
11. `interaction`
12. `selection`
13. `gizmo`
14. `materials`
15. `textures`
16. `animation`
17. `highlight`
18. `cameraFit`
19. `lighting`
20. `shadow`
21. `helpers`
22. `renderLoop`
23. `modelLoader`

这个顺序很重要，因为它基本反映了“谁依赖谁先可用”。后续新增 manager 时，建议先判断：

- 它是否依赖 renderer / camera / object / event bus
- 它是否会在 `start` 阶段订阅运行态事件
- 它的 `dispose` 是否需要在其他模块之前或之后执行

## 7. 启动、运行与销毁流程

### 7.1 启动流程总览

```mermaid
sequenceDiagram
    participant U as User / Playground
    participant E as CerebroEngine.create
    participant K as EngineKernel.create
    participant C as Config + Diagnostics + EventBus
    participant M as EngineModules
    participant L as LifecycleManager

    U->>E: create(container, options)
    E->>K: EngineKernel.create(...)
    K->>C: create ConfigManager / DiagnosticsManager / EventBus
    K->>M: createEngineModules(context)
    K->>L: registerEngineLifecycle(modules)
    K->>L: runPhase(register)
    K->>L: runPhase(init)
    K->>M: viewportManager.sync()
    K->>L: runPhase(start)
    K->>K: set state = running
    K->>E: return kernel
    E->>U: return CerebroEngine
```

### 7.2 引擎状态机

当前引擎运行状态定义在：

- [packages/core/src/core/types.ts](../../packages/core/src/core/types.ts)

状态包括：

- `idle`
- `initializing`
- `running`
- `disposed`

状态变化规则：

- `create()` 前为 `idle`
- 初始化过程中为 `initializing`
- 生命周期 `register / init / start` 完成后进入 `running`
- 调用 `dispose()` 或兜底清理后进入 `disposed`

### 7.3 生命周期管理

生命周期管理器定义在：

- [packages/core/src/lifecycle/LifecycleManager.ts](../../packages/core/src/lifecycle/LifecycleManager.ts)

关键机制：

- 所有模块按注册顺序执行 `register / init / start`
- `dispose` 按注册逆序执行
- 非 `dispose` 阶段失败会中断初始化
- `dispose` 阶段失败会继续释放剩余模块，并汇总错误抛出
- 只对真正进入过建立链路的模块执行释放，避免半初始化对象被重复清理

### 7.4 初始化失败兜底

`EngineKernel` 中已经实现初始化失败兜底逻辑：

- 统一归一错误为标准 `CerebroError`
- 记录 `engineInitializeFailed`
- 调用 `safeCleanupAfterInitializationFailure()`
- 清空 event bus
- 清理容器 DOM

这保证了即使初始化中途失败，也不会把引擎留在半可用状态。

### 7.5 销毁流程

销毁时 `EngineKernel.dispose()` 做了几层工作：

- 停止并释放已加载模型相关资源
- 调用生命周期 `dispose`
- 清空 scene diagnostics
- 清空事件监听
- 清空容器 DOM
- 无论中途是否报错，最终都会把状态置为 `disposed`

## 8. 对外稳定 facade 设计

当前业务侧必须通过 `CerebroEngine` 的稳定子门面使用能力。

### 8.1 当前子门面清单

- `engine.assets`
- `engine.helpers`
- `engine.capabilities`
- `engine.scene`
- `engine.camera`
- `engine.environment`
- `engine.selection`
- `engine.gizmo`
- `engine.materials`
- `engine.highlight`
- `engine.textures`
- `engine.transform`
- `engine.shadow`
- `engine.postprocessing`
- `engine.time`
- `engine.animation`
- `engine.render`
- `engine.events`
- `engine.diagnostics`

类型定义位于：

- [packages/core/src/core/facades.ts](../../packages/core/src/core/facades.ts)

公共导出入口位于：

- [packages/core/src/index.ts](../../packages/core/src/index.ts)

### 8.2 facade 设计原则

- 只暴露稳定业务语义
- 方法名尽量直接表达意图
- 按领域拆分子门面，避免单一入口持续膨胀
- 返回快照、布尔值或 `Promise<void | boolean>`，而不是直接回传内部实例

### 8.3 典型使用方式

```ts
const engine = await CerebroEngine.create(container, options)

await engine.assets.loadModelFromURL('/models/robot.glb')
engine.environment.setBackgroundColor('#101820')
engine.highlight.setSelectionEnabled(true)
engine.shadow.setEnabled(true)
engine.postprocessing.applyViewMode('inspect')
engine.animation.playSelectionClip()
```

### 8.4 新增 facade 能力时的标准落地路径

如果后续要新增一个业务能力，例如“剖切”“测量”“标注”“模型对比”，推荐沿着下面的路径实现：

1. 先定义业务语义，而不是先定义 three API 映射
2. 在 [packages/core/src/core/facades.ts](../../packages/core/src/core/facades.ts) 中补充对应子门面类型
3. 在 [packages/core/src/core/EngineKernel.ts](../../packages/core/src/core/EngineKernel.ts) 中增加稳定桥接方法
4. 新建对应 manager，并在 [packages/core/src/core/EngineModules.ts](../../packages/core/src/core/EngineModules.ts) 中装配
5. 需要跨模块协作时，优先补充事件定义到 [packages/core/src/events/event-map.ts](../../packages/core/src/events/event-map.ts)
6. 补充 diagnostics 快照字段、错误码和测试
7. 最后在 playground 中补一个最小可见用例，验证 facade 的真实接入体验

这个顺序的核心价值是：先稳定业务语义，再组织内部实现，避免再次走回“内部实现细节先暴露出去，后面难以收敛”的老路。

### 8.5 facade 能力面速查

为了让接手开发的同学快速知道“现在哪些能力已经对外可用”，这里按子门面做一份速查：

- `engine.assets`
  - 加载本地模型
  - 加载远程模型
  - 清空当前模型
- `engine.helpers`
  - 控制网格显示
  - 控制坐标轴显示
- `engine.capabilities`
  - 读取当前 backend
  - 查询 feature 是否可用
- `engine.scene`
  - 读取场景摘要
  - 按名称查对象快照
  - 按名称查 bounds
- `engine.camera`
  - 读取当前相机快照
- `engine.environment`
  - 设置背景色
  - 设置背景贴图与环境贴图
  - 设置背景/环境强度与旋转
  - 清空背景或环境
- `engine.selection`
  - 读取当前选中对象
  - 清空选择
- `engine.gizmo`
  - 启停 gizmo
  - 切换 mode / space
  - 按名称或按 selection attach
  - detach
- `engine.materials`
  - 按名称或按 selection 应用颜色/线框
  - 清理单对象、selection 或全部材质覆盖
- `engine.highlight`
  - 控制 hover/selection 高亮开关
  - 设置高亮颜色
  - 清理高亮
- `engine.textures`
  - 按名称或按 selection 应用 color/normal/roughness/metalness 贴图
  - 清理单通道、单对象、selection 或全部纹理覆盖
- `engine.transform`
  - 按名称或按 selection 设置 position / rotation / scale
  - 设置完整 transform
  - `lookAt`
  - `reset`
- `engine.shadow`
  - 控制全局阴影开关
  - 设置质量、bias、normalBias、coverage、maxDistance
  - 按名称或按 selection 设置 cast / receive
  - 清理单对象、selection 或全部阴影覆盖
- `engine.postprocessing`
  - 启停后处理
  - 应用 preset / quality profile / view mode / visual style
  - 控制 bloom / outline / fxaa
  - 控制 tone mapping、输出色彩空间、分辨率策略、pass 排序
  - 恢复基础语义组合
- `engine.time`
  - 设置 time scale
  - pause / resume / reset
- `engine.animation`
  - 列出 clips
  - 播放、暂停、恢复、停止
  - 显式过渡
  - 随机切换
  - 顺序编排
  - 支持按名称、按 selection、全局控制
- `engine.render`
  - 读取 canvas
  - 读取 viewport
  - 手动 resize
- `engine.events`
  - 订阅事件
  - 取消订阅事件
- `engine.diagnostics`
  - 读取当前诊断快照
  - 获取最近错误、事件和能力摘要

如果一个新需求无法自然归入这几个子门面之一，通常就意味着需要先重新思考语义分层，而不是马上加代码。

## 9. 核心基础设施

### 9.1 `ConfigManager`

文件：

- [packages/core/src/config/ConfigManager.ts](../../packages/core/src/config/ConfigManager.ts)
- [packages/core/src/config/types.ts](../../packages/core/src/config/types.ts)

职责：

- 合并默认配置与业务传入的 `EngineOptions`
- 输出冻结后的只读配置
- 当前管理：
  - `dracoPath`
  - `renderer`
  - `camera`
  - `controls`
  - `diagnostics`

关键实现：

- 分区浅合并
- `deepFreeze()` 冻结最终配置
- manager 只读访问，不在运行时被任意修改

### 9.2 类型化事件系统

核心文件：

- [packages/core/src/events/event-map.ts](../../packages/core/src/events/event-map.ts)

当前关键事件包括：

- 视口：`resize`
- 帧循环：`frameTick`、`beforeRender`、`afterRender`
- 场景：`sceneGraphChanged`、`modelBoundsCalculated`
- 资源：`modelLoadStart`、`modelLoadProgress`、`modelLoadError`
- 交互：`objectHovered`、`objectClicked`、`objectDoubleClicked`
- 选择：`selectionChanged`
- 动画：`animationStarted`、`animationPaused`、`animationStopped`、`animationFinished`
- 动画过渡：`animationTransitionStarted`、`animationTransitionCompleted`
- 动画序列：`animationSequenceStarted`、`animationSequenceStepChanged`、`animationSequenceCompleted`
- 诊断：`diagnostic`

设计意义：

- manager 间协作统一走事件而不是强耦合回调
- 事件名、载荷结构可编译期约束
- 方便接入 playground 和外部业务埋点

### 9.3 诊断系统

类型文件：

- [packages/core/src/diagnostics/types.ts](../../packages/core/src/diagnostics/types.ts)

当前 diagnostics 快照包含：

- `sdkVersion`
- `backend`
- `features`
- `capabilities`
- `resources`
- `environment`
- `scene`
- `runtime`
- `recentEvents`
- `recentErrors`

当前诊断用途：

- 记录引擎状态变化
- 记录 renderer 初始化与销毁
- 跟踪资源加载成功/失败
- 暴露场景摘要
- 暴露运行态、能力态和错误缓冲

## 10. 渲染与场景基础层

### 10.1 `SceneManager`

职责：

- 持有根场景 `sceneGraph`
- 作为 object、helper、lighting、environment 等模块的场景容器

### 10.2 `RendererManager`

文件：

- [packages/core/src/render/RendererManager.ts](../../packages/core/src/render/RendererManager.ts)

当前真实状态：

- 强绑定 `WebGLRenderer`
- 尚未进入双后端抽象

职责：

- 创建并持有 `WebGLRenderer`
- 把 canvas 挂入宿主容器
- 提供 `render / resize / dispose`
- 写入 renderer diagnostics

关键实现：

- 初始化成功后记录 backend=`webgl`
- 自动采集 `webgl2 / antialias / precision`
- 销毁时调用 `dispose()` 和 `forceContextLoss()`
- 未初始化访问时抛标准错误

### 10.3 `ViewportManager`

文件：

- [packages/core/src/render/ViewportManager.ts](../../packages/core/src/render/ViewportManager.ts)

职责：

- 同步容器尺寸与像素比
- 响应浏览器 `resize`
- 更新 diagnostics 中的 viewport
- 派发 `resize` 事件

关键实现：

- `pixelRatio='auto'` 时限制最大为 `2`
- 统一通过 `rendererManager.resize()` 更新 renderer

### 10.4 `RenderLoopManager`

文件：

- [packages/core/src/render/RenderLoopManager.ts](../../packages/core/src/render/RenderLoopManager.ts)

职责：

- 启动浏览器帧循环
- 推进时间
- 派发 `frameTick / beforeRender / afterRender`
- 调用 `postProcessingManager.render()`

关键实现：

- 渲染失败会记录诊断并停表
- 渲染输出统一经过 `PostProcessingManager.render()`

### 10.5 `ObjectManager`

文件：

- [packages/core/src/scene/ObjectManager.ts](../../packages/core/src/scene/ObjectManager.ts)

职责：

- 提供 `add / remove / findByName / findById / traverse / disposeObject`
- 统一管理场景对象与资源释放

关键实现：

- `add/remove/disposeObject` 后派发 `sceneGraphChanged`
- 深度释放 geometry/material/texture
- 新增共享资源保护：被标记为共享的资源不会被误释放

共享资源工具位于：

- [packages/core/src/assets/shared-resource.ts](../../packages/core/src/assets/shared-resource.ts)

### 10.6 `BoundsManager`

职责：

- 计算对象包围盒、中心、尺寸、最大维度
- 为灯光适配、相机聚焦、scene summary 查询服务

### 10.7 `TransformManager`

职责：

- 提供位置、旋转、缩放、完整 transform、lookAt、reset 语义
- 由 `EngineKernel` 桥接到按名称/按 selection 的 facade 能力

## 11. 相机与控制层

### 11.1 `CameraManager`

文件：

- [packages/core/src/camera/CameraManager.ts](../../packages/core/src/camera/CameraManager.ts)

职责：

- 只负责默认透视相机本体
- 根据配置初始化 `fov / near / far / position`
- 监听 `resize` 更新 `aspect`

### 11.2 `ControlsManager`

文件：

- [packages/core/src/controls/ControlsManager.ts](../../packages/core/src/controls/ControlsManager.ts)

职责：

- 管理 `OrbitControls`
- 监听 `beforeRender` 做阻尼更新

关键实现：

- 已与 `CameraManager` 解耦
- 提供 `isReady`，供其他模块防御性访问

### 11.3 `CameraFitManager`

文件：

- [packages/core/src/camera/CameraFitManager.ts](../../packages/core/src/camera/CameraFitManager.ts)

职责：

- 监听 `modelBoundsCalculated`
- 根据包围盒自动调整相机和 controls target

关键实现：

- 使用 `gsap` 做平滑过渡
- 根据 `maxDim` 和相机 `fov` 计算观察距离

## 12. 资源与环境层

### 12.1 `ModelLoaderManager`

职责：

- 根据扩展名选择对应模型 loader
- 支持 `gltf/glb/fbx/obj/stl`
- 统一资源加载诊断
- 保留 GLTF / FBX 动画片段
- 接入远程 URL 模型缓存

关键实现细节：

- 本地文件通过 blob URL 加载，结束后主动 `revokeObjectURL`
- 远程 URL 路径走 `AssetCacheManager`
- 相同 URL 只加载一次源模型，每次返回 clone
- query/hash URL 的扩展名推断已修复
- `DRACOLoader` 已纳入 `dispose()` 释放
- 晚到的异步模型结果在引擎已销毁时会被丢弃并释放

### 12.2 `AssetCacheManager`

职责：

- 统一 URL 级资源缓存
- 提供 `acquire / release / getState / clear / dispose`

当前已接入：

- 模型缓存
- 纹理缓存
- 环境缓存

关键实现细节：

- 统一引用计数
- 同 URL 结果复用
- 失败资源记录与重试后清理
- 资源真正无人引用后才执行 disposer

### 12.3 `EnvironmentManager`

文件：

- [packages/core/src/environment/EnvironmentManager.ts](../../packages/core/src/environment/EnvironmentManager.ts)

职责：

- 管理 `background` 与 `environment` 两条独立语义
- 支持背景色、背景贴图、环境贴图
- 支持强度与水平旋转控制
- 支持 HDRI 与 PMREM

关键实现细节：

- `background / environment` 分离
- `.hdr` 与普通全景图统一入口
- 使用 `PMREMGenerator` 生成 environment 纹理
- 通过 `backgroundRequestVersion / environmentRequestVersion` 防御异步晚到结果
- 已在 `dispose()` 中设置 `disposed` 标记并使未完成请求失效

## 13. 交互、选择、高亮与编辑层

### 13.1 `InteractionManager`

职责：

- 管理 raycaster 和 pointer 坐标
- 监听 `pointermove / pointerleave / click / dblclick`
- 输出稳定交互快照

当前输出结构：

- `objectId`
- `name`
- `type`
- `point`
- `distance`
- `clientX`
- `clientY`

关键实现细节：

- 过滤 helper / light / `c3dIgnoreInteraction` 对象
- 命中子 mesh 时向上归一到稳定交互目标
- 引入 pickable cache，并在 `sceneGraphChanged` 时失效

### 13.2 `SelectionManager`

文件：

- [packages/core/src/interaction/SelectionManager.ts](../../packages/core/src/interaction/SelectionManager.ts)

职责：

- 基于 `objectClicked` 维护当前 selection

关键实现细节：

- 只维护单选
- 重复点击同一对象不会重复派发 `selectionChanged`
- `clear()` 与 `dispose()` 都会发 `selectionChanged(null)`

### 13.3 `HighlightManager`

文件：

- [packages/core/src/highlight/HighlightManager.ts](../../packages/core/src/highlight/HighlightManager.ts)

职责：

- 在 `objectHovered` 和 `selectionChanged` 事件之上维护高亮
- 与 `MaterialManager` 协作，不污染业务手动材质覆盖

关键实现细节：

- hover 和 selection 各自有独立开关与颜色
- 通过 `highlight:hover`、`highlight:selection` 两个作用域叠加
- 清理高亮时不会误清手动覆盖

### 13.4 `GizmoManager`

职责：

- 提供 `TransformControls` 的 facade 化入口
- 与 `SelectionManager` 联动 attach/detach
- 与 `OrbitControls` 做拖拽互斥

## 14. 材质与纹理层

### 14.1 `MaterialManager`

当前是系统里很关键的一层，它不只是“改颜色”，而是“多语义材质覆盖分层器”。

文件：

- [packages/core/src/materials/MaterialManager.ts](../../packages/core/src/materials/MaterialManager.ts)

当前作用域类型：

- `manual`
- `texture:manual`
- `highlight:hover`
- `highlight:selection`

优先级顺序：

- `manual`
- `texture:manual`
- `highlight:hover`
- `highlight:selection`

这意味着：

- 手动颜色/线框覆盖是基础层
- 手动纹理覆盖在其上叠加
- hover/selection 高亮是最上层视觉层

关键实现细节：

- 首次覆盖时缓存原始材质引用
- 每次应用覆盖时 clone 原材质，而不是污染原材质
- 多层作用域通过 `resolveMaterialState()` 合并
- 清理某一层只恢复该层，不影响其他层
- 所有层清空后才真正恢复原始材质

### 14.2 `TextureManager`

文件：

- [packages/core/src/textures/TextureManager.ts](../../packages/core/src/textures/TextureManager.ts)

当前支持通道：

- `color-map`
- `normal-map`
- `roughness-map`
- `metalness-map`

职责：

- 加载纹理
- 应用到 `MaterialManager` 的 `texture:manual` 作用域
- 管理按对象/按通道的 URL 状态
- 管理纹理缓存引用

关键实现细节：

- 纹理缓存由 `AssetCacheManager` 承担
- 不同通道的相同 URL 以不同 cache key 隔离，避免颜色空间污染
- color map 自动设置 `SRGBColorSpace`
- 使用 `requestVersions` 防御晚到纹理请求覆盖新状态
- `dispose()` 时会使所有待完成请求失效

## 15. 时间与动画层

### 15.1 `TimeManager`

文件：

- [packages/core/src/time/TimeManager.ts](../../packages/core/src/time/TimeManager.ts)

职责：

- 统一维护：
  - `frame`
  - `rawDeltaSeconds`
  - `deltaSeconds`
  - `elapsedSeconds`
  - `timeScale`
  - `paused`

关键实现细节：

- `tick()` 每帧由 `RenderLoopManager` 驱动
- `pause()` 和 `resume()` 会清空 `lastTimestampMs`，避免恢复时产生脏 delta

### 15.2 `AnimationManager`

文件：

- [packages/core/src/animation/AnimationManager.ts](../../packages/core/src/animation/AnimationManager.ts)

职责：

- 注册模型上的动画片段
- 持有每个对象对应的 `AnimationMixer`
- 统一播放、暂停、恢复、停止、过渡、随机切换、序列编排
- 输出动画状态快照与生命周期事件

关键实现细节：

- 监听 `frameTick` 推进 mixer
- `registerObject()` 从模型 `userData` 中读取动画片段
- 支持显式过渡 `transitionSeconds`
- 支持随机切换模式：
  - `avoid-current`
  - `allow-current`
  - `idle-only`
- 支持序列编排：
  - `once`
  - `repeat-sequence`
- 支持 `iterationCount`
- 输出稳定事件：
  - `animationStarted`
  - `animationPaused`
  - `animationResumed`
  - `animationStopped`
  - `animationFinished`
  - `animationTransitionStarted`
  - `animationTransitionCompleted`
  - `animationSequenceStarted`
  - `animationSequenceStepChanged`
  - `animationSequenceCompleted`

## 16. 阴影层

### 16.1 `ShadowManager`

文件：

- [packages/core/src/shadow/ShadowManager.ts](../../packages/core/src/shadow/ShadowManager.ts)

职责：

- 管理全局阴影开关
- 管理 `low / medium / high` 阴影质量语义
- 管理对象级 cast / receive shadow
- 管理 bias、normalBias、coverage、maxDistance

关键实现细节：

- 通过 `LightingManager.mainDirectionalLight` 同步阴影相机参数
- 通过 `RendererManager.instance.shadowMap` 同步 renderer 阴影状态
- 每次对象级覆盖前会抓取 `originalFlags`
- `clearByName / clearById / clearAll` 会恢复对象原始阴影标记，而不是简单归零

## 17. 后处理层

### 17.1 `PostProcessingManager`

这是当前系统里语义最复杂的一层。

文件：

- [packages/core/src/postprocessing/PostProcessingManager.ts](../../packages/core/src/postprocessing/PostProcessingManager.ts)

基础能力：

- `EffectComposer`
- `RenderPass`
- `OutlinePass`
- `UnrealBloomPass`
- `FXAAPass`

职责：

- 管理后处理主开关
- 管理各 pass 的启停和参数
- 管理业务友好的稳定语义组合
- 管理 hover/selection outline 联动

当前稳定语义体系：

- 预设：`performance / clarity / cinematic`
- 质量档位：`performance / balanced / quality`
- 视图模式：`browse / inspect / present`
- 视觉风格：`technical / balanced / cinematic`
- Bloom 风格：`subtle / balanced / dramatic`
- Outline 风格：`soft / balanced / bold`
- 输出风格：`neutral / vivid / filmic`
- 抗锯齿风格：`disabled / balanced / refined`
- 分辨率策略：`manual / auto-performance / auto-balanced / auto-quality`
- pass 排序：`outline-before-bloom / bloom-before-outline`
- outline 作用域：`all / hover-only / selection-only`

关键实现细节：

- `state` 中维护 `semanticBase` 和 `overrideKeys`
- 任何业务组合应用后，都会记录“基础语义来源”
- 手动调参后，偏离基础组合的维度会进入 `overrideKeys`
- 当运行态重新回到稳定组合时，会自动恢复子语义标签
- 当前支持自动恢复：
  - `qualityProfile`
  - `bloomStyle`
  - `outputStyle`
  - `antiAliasingStyle`
  - `visualStyle`
  - `viewMode`
- `visualStyle` 的自动恢复已经修正为按真实运行时组合判断，而不是依赖子标签是否存在
- `restoreBaseSemantic()` 可一键恢复当前基础组合

## 18. 关键业务流程说明

### 18.1 模型加载到场景接入流程

```mermaid
flowchart TD
    A["engine.assets.loadLocalModel / loadModelFromURL"] --> B["EngineKernel"]
    B --> C["ModelLoaderManager"]
    C --> D["Object3D"]
    D --> E["EngineKernel.integrateModel"]
    E --> F["ObjectManager.add"]
    E --> G["AnimationManager.registerObject"]
    E --> H["BoundsManager.calculate"]
    H --> I["LightingManager.adjustToBounds"]
    E --> J["eventBus.emit(modelBoundsCalculated)"]
    J --> K["CameraFitManager"]
    E --> L["syncSceneDiagnostics"]
```

流程细节：

- `EngineKernel` 先检查状态是否为 `running`
- loader 返回模型后，如果内核已不在 `running`，会直接丢弃并释放资源
- 接入场景后会自动：
  - 注册动画
  - 计算 bounds
  - 调整灯光
  - 通知相机自动聚焦
  - 更新 diagnostics.scene

### 18.2 交互到选择到高亮流程

```mermaid
flowchart TD
    A["DOM Pointer Event"] --> B["InteractionManager"]
    B --> C["objectHovered / objectClicked / objectDoubleClicked"]
    C --> D["SelectionManager"]
    C --> E["HighlightManager"]
    D --> F["selectionChanged"]
    F --> E
    F --> G["GizmoManager"]
```

流程细节：

- `InteractionManager` 统一做拾取
- `SelectionManager` 只消费点击事件，不重复做 raycast
- `HighlightManager` 同时监听 hover 和 selection
- `GizmoManager` 基于 selection 自动 attach/detach

### 18.3 材质与纹理叠加流程

```mermaid
flowchart TD
    A["engine.materials / engine.textures / engine.highlight"] --> B["MaterialManager"]
    A2["TextureManager"] --> B
    B --> C["作用域分层合并"]
    C --> D["clone material"]
    D --> E["apply resolved state"]
    E --> F["node.material = override material"]
```

流程细节：

- 颜色/线框、纹理、高亮不是互相覆盖，而是按作用域叠加
- 真正写回 mesh 的永远是 clone 出来的 override material
- 最终清理时恢复原始 material

### 18.4 时间与动画流程

```mermaid
flowchart TD
    A["requestAnimationFrame"] --> B["RenderLoopManager"]
    B --> C["TimeManager.tick"]
    C --> D["frameTick"]
    D --> E["AnimationManager"]
    B --> F["beforeRender"]
    B --> G["PostProcessingManager.render"]
    B --> H["afterRender"]
```

### 18.5 清理与销毁流程

清理模型时：

- 停止动画
- 清理高亮
- 清理选择
- detach gizmo
- 清理阴影覆盖
- 清理纹理覆盖
- 清理材质覆盖
- 释放对象资源
- 释放缓存引用

销毁引擎时：

- 调用全部 manager 的 `dispose`
- 清理 DOM
- 清理 event bus
- 清空 scene diagnostics

### 18.6 状态归属原则

当前系统虽然模块较多，但状态归属其实比较清晰。新同学在阅读或扩展时，可以按下面的方式判断“某个状态应该放在哪里”：

- 引擎级状态：放在 `EngineKernel`，例如运行状态、已加载模型集合、主能力快照
- 领域级运行状态：放在对应 manager，例如 selection、highlight、animation、postprocessing
- 配置真值：放在 `ConfigManager`，运行期默认只读
- 观测快照：放在 diagnostics，而不是作为业务主状态反向驱动逻辑
- 广播型变化：通过事件系统传播，而不是让多个模块各自轮询

一个简单判断标准是：如果某个值会驱动某一类行为，并且存在明确的领域 owner，那它应该只有一个 owner；如果只是为了观测、调试、埋点，就进入 diagnostics。

### 18.7 功能到模块的快速映射

为了让接手开发的同学更快定位，这里给出“功能语义 -> 主要实现位置”的索引：

- 加载本地/远程模型：`AssetFacade` -> `EngineKernel` -> `ModelLoaderManager` / `AssetCacheManager`
- 模型接入场景：`EngineKernel.integrateModel()` -> `ObjectManager` / `BoundsManager` / `AnimationManager` / `LightingManager`
- 场景查询：`SceneFacade` -> `ObjectManager` / `BoundsManager`
- 相机自动适配：`CameraFitManager`
- 背景与环境贴图：`EnvironmentManager`
- 点击拾取与 hover：`InteractionManager`
- 单选状态：`SelectionManager`
- 选中高亮与悬停高亮：`HighlightManager` + `MaterialManager`
- 变换控制器：`GizmoManager`
- 位置旋转缩放语义：`TransformManager`
- 材质手动覆盖：`MaterialManager`
- 纹理通道覆盖：`TextureManager`
- 时间推进：`TimeManager`
- 动画播放、切换、序列：`AnimationManager`
- 对象阴影控制与全局阴影质量：`ShadowManager`
- 后处理预设与语义组合：`PostProcessingManager`
- 渲染主循环：`RenderLoopManager`
- 视口同步：`ViewportManager`
- 网格与坐标轴辅助：`HelperManager`
- 诊断与错误记录：`DiagnosticsManager` / `CerebroError` / `error-codes`

## 19. 测试与验证体系

### 19.1 测试位置

当前测试已统一收口到：

- [packages/core/tests](../../packages/core/tests)

当前已存在的核心测试文件包括：

- `animation-manager.test.ts`
- `asset-cache-manager.test.ts`
- `cerebro-engine.test.ts`
- `cerebro-error.test.ts`
- `diagnostics-manager.test.ts`
- `engine-kernel.test.ts`
- `environment-manager.test.ts`
- `event-bus.test.ts`
- `gizmo-manager.test.ts`
- `highlight-manager.test.ts`
- `interaction-manager.test.ts`
- `material-manager.test.ts`
- `model-loader-manager.test.ts`
- `post-processing-manager.test.ts`
- `selection-manager.test.ts`
- `shadow-manager.test.ts`
- `texture-manager.test.ts`
- `time-manager.test.ts`
- `transform-manager.test.ts`

### 19.2 当前验证命令

核心包：

```bash
pnpm --filter @cerebro3d/core run typecheck
pnpm --filter @cerebro3d/core run test
```

playground：

```bash
pnpm --filter playground run build
pnpm dev
```

仓库级：

```bash
pnpm build:all
```

### 19.3 当前测试重点

- facade 行为正确
- 生命周期边界稳定
- 资源缓存与释放正确
- 交互、选择、高亮链路正确
- 环境、纹理、材质链路正确
- 动画、阴影、后处理语义正确
- 关键 review bug 均有回归测试

### 19.4 推荐补充验证方法

除了自动化测试，新开发人员接手后建议保留下面几类人工验证：

- playground 冒烟：确认加载模型、切换环境、选中、高亮、动画、后处理都可操作
- 资源清理验证：反复加载/清空/销毁，观察是否出现残留 canvas、重复事件、异常报错
- 语义回归验证：对材质、纹理、阴影、后处理执行“设置-清除-恢复”链路，确认能回到原始状态
- 异步竞态验证：加载大模型或慢资源时，中途切换配置、清空模型或销毁引擎，确认晚到结果不会污染当前状态

### 19.5 测试补充优先级建议

如果后续继续补测试，建议按下面优先级推进：

1. facade 到 kernel 的桥接行为测试
2. 各 manager 的状态恢复、异步竞态、dispose 测试
3. 事件发射顺序和载荷结构测试
4. playground 关键接入路径的冒烟级集成测试

其中最值得持续回归的，是“异步请求晚到”“多层覆盖恢复”“销毁后残留写入”这三类问题。

## 20. 新人快速上手建议

推荐阅读顺序：

1. [README.md](../../README.md)
2. [docs/zh/README.md](./README.md)
3. [docs/zh/cerebro3d-task-plan.md](./cerebro3d-task-plan.md)
4. [docs/zh/cerebro3d-architecture-v2.md](./cerebro3d-architecture-v2.md)
5. 本文档
6. [packages/core/src/core/CerebroEngine.ts](../../packages/core/src/core/CerebroEngine.ts)
7. [packages/core/src/core/EngineKernel.ts](../../packages/core/src/core/EngineKernel.ts)
8. [packages/core/src/core/EngineModules.ts](../../packages/core/src/core/EngineModules.ts)

推荐调试路径：

1. 先跑 `pnpm dev`
2. 从 `apps/playground/src/App.vue` 观察 facade 的真实使用方式
3. 从 `CerebroEngine` 找到对应 facade
4. 进入 `EngineKernel` 找桥接方法
5. 再进入具体 manager 看真实实现
6. 最后用 `packages/core/tests` 对照语义和边界

### 20.1 推荐阅读源码顺序

如果希望在 1 到 2 小时内快速建立系统认知，推荐用下面这个顺序读源码：

1. `CerebroEngine`：先理解对外 API 长什么样
2. `EngineKernel`：理解 facade 如何被转译成内部调用
3. `EngineModules`：理解系统到底有哪些 manager、装配顺序是什么
4. `LifecycleManager` + `event-map`：理解模块协作底座
5. `RendererManager` / `RenderLoopManager` / `ViewportManager`：理解主运行时
6. `ModelLoaderManager` / `ObjectManager` / `EnvironmentManager`：理解资源和场景主链路
7. `SelectionManager` / `HighlightManager` / `GizmoManager`：理解交互链路
8. `MaterialManager` / `TextureManager` / `AnimationManager` / `ShadowManager` / `PostProcessingManager`：理解复杂语义层

### 20.2 推荐开发切入方式

新同学第一次提交代码时，建议优先选择以下类型任务熟悉系统：

- 为现有 facade 补充一个缺失但边界清晰的小能力
- 为某个 manager 增补 diagnostics 或回归测试
- 补充 playground 中的演示入口
- 修复异步清理、状态恢复、语义覆盖这类局部问题

不建议一上来就直接做跨 manager 的大改，尤其不要跳过 facade 和 kernel 直接让业务使用内部实例。

### 20.3 常见排障入口

遇到问题时，通常可以按下面路径定位：

1. 先看是否有 facade 调用层面的参数或调用时机错误
2. 再看 `EngineKernel` 是否做了状态守卫、对象查找或统一清理
3. 再看对应 manager 的内部状态和 request version / override state / cache state
4. 同时结合 diagnostics 快照、近期事件和测试用例定位是否是竞态、状态恢复或资源释放问题

高频问题类型通常集中在：

- 异步晚到结果覆盖新状态
- 清理链路不完整导致残留覆盖
- 事件顺序与预期不一致
- facade 语义和底层 three 行为之间存在差值

### 20.4 常见开发任务应该改哪些文件

下面这张“任务到文件”的索引，对第一次接手很有帮助：

- 新增对外能力：先看 `core/facades.ts`、`core/CerebroEngine.ts`、`core/EngineKernel.ts`
- 新增内部模块：看 `core/EngineModules.ts`、`lifecycle/LifecycleManager.ts`
- 新增或调整事件：看 `events/event-map.ts`
- 新增配置项：看 `config/types.ts`、`config/defaults.ts`、`config/ConfigManager.ts`
- 新增诊断字段：看 `diagnostics/types.ts`、`diagnostics/DiagnosticsManager.ts`
- 新增错误码：看 `diagnostics/error-codes.ts`
- 补回归测试：看 `packages/core/tests`
- 增加接入演示：看 `apps/playground/src/App.vue`

### 20.5 标准开发 checklist

后续任何需求开发，建议默认按这个 checklist 走：

1. 先确认需求属于哪个 facade 领域
2. 明确是否需要新增事件、配置项、诊断字段或错误码
3. 在 `EngineKernel` 中设计桥接方式，避免 facade 直接碰内部模块
4. 在 manager 内部实现业务逻辑，并补齐异步竞态与 dispose 防御
5. 为新增行为补测试，至少覆盖正常链路、清理链路和异常链路
6. 在 playground 做最小接入验证
7. 最后检查是否破坏了 facade-only、生命周期、统一清理和诊断收口这四条主原则

如果是复杂需求，额外再问自己三个问题：

- 这个状态应该由谁唯一持有
- 这个变化应该靠事件广播还是直接调用
- 这个能力未来进入双后端时是否还能成立

## 21. 当前局限与下一阶段重点

### 21.1 当前局限

- 当前渲染后端仍是 WebGL-only
- `RendererManager` 尚未拆成真正的 backend 抽象
- capability 仍是 diagnostics 驱动的轻量能力摘要
- 高级 WebGPU 能力、TSL、compute、WebGPU 后处理尚未开始

### 21.2 下一阶段重点

下一阶段建议直接进入阶段 D：

- `CapabilityManager`
- `IRenderBackend`
- `RenderBackendManager`
- `WebGLBackend`
- `WebGPUBackend`
- 更完整的 fallback 与 diagnostics 语义

对应规划文档：

- [docs/zh/cerebro3d-phase-d-checklist.md](./cerebro3d-phase-d-checklist.md)

### 21.3 继续演进时必须守住的架构原则

即使进入阶段 D 甚至更后面的阶段，也建议继续把下面几条作为硬约束：

- 不恢复旧的平铺兼容 API
- 不让业务侧直接绑定具体渲染后端实例
- 不把 diagnostics 当成业务状态源
- 不在 manager 之间建立越来越多的双向强耦合
- 不为了短期功能而绕过生命周期、事件系统和统一清理链路

这些原则是当前 A/B/C 阶段架构收敛最重要的成果，也是后续能否继续扩展到双后端和更复杂能力的基础。

## 22. 交接结论

当前 `Cerebro3D-SDK` 已不再是一个零散的 three demo，而是一个已经形成稳定 facade、模块装配、生命周期、诊断、资源治理和业务语义分层的 SDK 内核。

对新开发人员来说，最重要的理解方式是：

- 对外看 `CerebroEngine` facade
- 对内看 `EngineKernel` 协调
- 模块装配看 `EngineModules`
- 系统协作看 `EventBus + LifecycleManager`
- 业务语义重点看 `MaterialManager / TextureManager / AnimationManager / ShadowManager / PostProcessingManager`

只要按这个顺序理解，就能比较快地进入当前系统并继续开发。
