# Cerebro3D-SDK 架构设计 V2

## 1. 目标

本文档定义 `Cerebro3D-SDK` 的下一代架构方向，核心约束只有一个：

`Cerebro3D-SDK` 必须从当前仅支持 WebGL 的模型浏览底座，演进为同时支持 WebGL 和 WebGPU 的双后端 SDK。

V2 设计需要满足：

- 保留当前基于 `manager` 的模块组织方式
- 支持逐步迁移，而不是一次性重写
- 保持业务侧 API 尽量稳定
- 将 WebGPU 专属能力与通用能力清晰隔离
- 为后续材质、后处理、Compute、TSL、XR 预留结构空间

## 2. 当前架构评估

### 2.1 当前实现的优点

- `CerebroEngine` 作为门面入口，使用成本低
- 当前已经形成 `manager` 分层雏形，便于扩展
- 已存在事件总线，可以作为模块协作基础
- 模型加载、相机聚焦、灯光适配、渲染循环已经打通

### 2.2 当前实现的主要问题

- `RendererManager` 强绑定 `WebGLRenderer`
- `CameraManager` 同时负责相机和 controls，职责过重
- `EventBus` 未类型化，模块增多后维护成本会快速上升
- 缺少 object、transform、interaction、material、texture、environment 等基础层
- 没有渲染后端抽象，无法自然引入 WebGPU
- 没有能力探测和自动降级策略
- 材质与效果层还没有区分“通用意图”和“后端实现”

## 3. 官方约束对架构的影响

V2 架构需要尊重 Three.js 官方能力边界：

1. `WebGPURenderer` 是独立渲染器线路，初始化是异步的
2. WebGPU 方向推荐使用 `three/webgpu` 与 `three/tsl`
3. `ShaderMaterial` 与 `RawShaderMaterial` 只能用于 WebGL，不适合作为长期跨后端抽象
4. `StorageTexture`、`BufferGeometry.indirect` 等属于 WebGPU 专属能力
5. TSL / NodeMaterial 是后续跨后端高级材质的主线路

因此架构上必须做到：

- 通用模块不能直接依赖 `WebGLRenderer`
- 后端专属能力必须通过 capability-aware 方式暴露
- 材质、后处理、特效必须区分“公共接口”和“后端实现”

## 4. V2 设计原则

### 4.1 核心层后端无关

核心模块只依赖接口，不直接依赖具体 renderer 类。

好的方式：

- `SceneManager` 依赖 `IRenderBackend`
- `EnvironmentManager` 依赖 `RenderBackendCapabilities`

避免的方式：

- `SceneManager` 内直接 import `WebGLRenderer`
- 公共材质 API 假定 `ShaderMaterial` 永远可用

### 4.2 统一对外门面

业务侧仍然只应该面对一个统一引擎对象：

```ts
const engine = await CerebroEngine.create('app', {
  backend: 'auto'
})
```

默认情况下，业务方不需要关心最终启动的是 WebGL 还是 WebGPU。

### 4.3 异步化引擎启动

由于 WebGPU 初始化是异步的，V2 应从当前的同步构造方式改为异步工厂方式。

推荐：

```ts
const engine = await CerebroEngine.create(container, options)
```

不推荐继续沿用：

```ts
const engine = new CerebroEngine(container)
engine.init()
```

### 4.4 能力驱动的功能暴露

能力型 API 应允许业务显式判断支持情况：

```ts
if (engine.capabilities.webgpu.compute) {
  // 启用 compute 管线
}
```

不能默认假装所有功能都支持。

### 4.5 意图与实现分离

业务 API 只表达意图：

- 设置环境贴图
- 开启高亮
- 启用 outline

内部实现再根据后端决定：

- WebGL 实现
- WebGPU 实现
- fallback 实现

## 5. 目标总体架构

```text
CerebroEngine
  EngineKernel
    ConfigManager
    LifecycleManager
    TypedEventBus
    CapabilityManager
    RenderBackendManager
      WebGLBackend
      WebGPUBackend
    RenderLoopManager
    SceneManager
    ObjectManager
    BoundsManager
    CameraManager
    ControlsManager
    LightingManager
    AssetManager
    MaterialManager
    TextureManager
    EnvironmentManager
    InteractionManager
    AnimationManager
    HelperManager
    DiagnosticsManager
```

WebGPU 专属分支：

```text
RenderBackendManager
  WebGPUBackend
    TSLManager
    WebGPUMaterialManager
    ComputeManager
    GPUBufferManager
    GPUTextureManager
    WebGPUPostFXManager
```

## 6. 推荐目录结构

```text
packages/core/src/
  core/
    CerebroEngine.ts
    EngineKernel.ts
    EngineContext.ts
    types.ts
  config/
    ConfigManager.ts
    defaults.ts
  events/
    TypedEventBus.ts
    event-map.ts
  lifecycle/
    LifecycleManager.ts
  capabilities/
    CapabilityManager.ts
    capability-types.ts
  render/
    RenderBackendManager.ts
    RenderLoopManager.ts
    ViewportManager.ts
    RenderTargetManager.ts
    interfaces.ts
    backends/
      webgl/
        WebGLBackend.ts
        WebGLPostFXBridge.ts
      webgpu/
        WebGPUBackend.ts
        WebGPUManager.ts
        TSLManager.ts
        WebGPUMaterialManager.ts
        ComputeManager.ts
        GPUBufferManager.ts
        GPUTextureManager.ts
        WebGPUPostFXManager.ts
  scene/
    SceneManager.ts
    ObjectManager.ts
    HierarchyManager.ts
    TransformManager.ts
    BoundsManager.ts
    LayerManager.ts
  camera/
    CameraManager.ts
    CameraFitManager.ts
    CameraAnimationManager.ts
    ViewpointManager.ts
  controls/
    ControlsManager.ts
    InputManager.ts
    GestureManager.ts
  assets/
    AssetManager.ts
    LoaderRegistry.ts
    AssetQueueManager.ts
    AssetCacheManager.ts
    AssetPostProcessor.ts
    loaders/
      ModelLoaderManager.ts
      TextureLoaderManager.ts
      CompressionManager.ts
  materials/
    MaterialManager.ts
    MaterialFactory.ts
    MaterialEditor.ts
    PBRManager.ts
  textures/
    TextureManager.ts
    EnvironmentManager.ts
  interaction/
    InteractionManager.ts
    SelectionManager.ts
    HighlightManager.ts
    GizmoManager.ts
  animation/
    TimeManager.ts
    AnimationManager.ts
    TweenManager.ts
  helpers/
    HelperManager.ts
  diagnostics/
    DiagnosticsManager.ts
    PerformanceProfiler.ts
  utils/
  index.ts
```

## 7. 核心接口设计建议

### 7.1 EngineOptions

```ts
export type RenderBackendType = 'auto' | 'webgl' | 'webgpu'

export interface EngineOptions {
  backend?: RenderBackendType
  debug?: boolean
  dracoPath?: string
  ktx2Path?: string
  meshoptEnabled?: boolean
  antialias?: boolean
  alpha?: boolean
  powerPreference?: 'default' | 'high-performance' | 'low-power'
  preserveDrawingBuffer?: boolean
  camera?: Partial<CameraOptions>
  controls?: Partial<ControlsOptions>
  scene?: Partial<SceneOptions>
  lighting?: Partial<LightingOptions>
  interaction?: Partial<InteractionOptions>
  postprocessing?: Partial<PostProcessingOptions>
}
```

### 7.2 渲染后端接口

```ts
export interface IRenderBackend {
  readonly type: 'webgl' | 'webgpu'
  readonly capabilities: RenderBackendCapabilities
  readonly domElement: HTMLCanvasElement

  init(container: HTMLElement, options: RenderBackendInitOptions): Promise<void>
  resize(width: number, height: number, pixelRatio: number): void
  render(scene: Scene, camera: Camera): void
  dispose(): void
}

export interface RenderBackendCapabilities {
  webgl: boolean
  webgpu: boolean
  tsl: boolean
  compute: boolean
  storageBuffer: boolean
  storageTexture: boolean
  postprocessing: {
    webglComposer: boolean
    webgpuNodes: boolean
  }
}
```

### 7.3 引擎上下文

```ts
export interface EngineContext {
  container: HTMLElement
  events: TypedEventBus<EngineEventMap>
  config: ConfigManager
  capabilities: CapabilityManager
  backend: IRenderBackend
}
```

建议每个 manager 只接收必要上下文，而不是任意访问整个引擎实例。

## 8. 事件系统设计

当前 `EventBus` 应升级为类型化事件总线。

建议模式：

```ts
export interface EngineEventMap {
  'engine:init': void
  'engine:dispose': void
  'render:before': { delta: number; elapsed: number }
  'render:after': { delta: number; elapsed: number }
  'viewport:resize': { width: number; height: number; pixelRatio: number }
  'asset:load:start': { url: string }
  'asset:load:progress': { url: string; loaded: number; total: number }
  'asset:load:error': { url: string; error: unknown }
  'scene:object:added': { object: Object3D }
  'interaction:pick': { object: Object3D | null; point?: Vector3 }
}
```

收益：

- 重构安全性更高
- 模块扩张后更好维护
- 事件命名和参数不易漂移

## 9. 渲染后端分层策略

### 9.1 RenderBackendManager 职责

`RenderBackendManager` 负责：

- 探测环境支持情况
- 根据策略选择后端
- 异步初始化具体后端
- 暴露统一渲染接口
- 暴露能力矩阵
- 输出 fallback 诊断信息

不应负责：

- scene 业务逻辑
- 材质策略
- 交互逻辑

### 9.2 WebGLBackend 职责

`WebGLBackend` 负责：

- 持有 `WebGLRenderer`
- 处理 WebGL 专属初始化
- 承接传统后处理生态
- 承接 WebGL 专属 shader 管线

### 9.3 WebGPUBackend 职责

`WebGPUBackend` 负责：

- 持有 `WebGPURenderer`
- 处理异步初始化与回退策略
- 暴露 WebGPU 专属能力
- 对接 TSL 材质与节点化效果
- 预留 compute 与 GPU 存储通道

## 10. 材质架构设计

这部分是 V2 的关键决策点之一。

### 10.1 不要让公共 API 带有渲染器偏见

避免暴露这种 API：

```ts
engine.materials.applyShaderMaterial(mesh, shaderMaterial)
```

这会把 WebGL-only 假设直接带进 SDK 公共层。

### 10.2 推荐的材质抽象

公共侧：

```ts
engine.materials.apply(mesh, {
  type: 'pbr',
  baseColor: '#808080',
  metalness: 0.2,
  roughness: 0.7
})
```

内部解析：

- WebGL：映射为 `MeshStandardMaterial`
- WebGPU：映射为兼容的 PBR node/material 实现

### 10.3 高级自定义材质

建议分三层：

- 第一层：预设材质
- 第二层：结构化材质描述
- 第三层：后端专属 escape hatch

例如：

```ts
engine.materials.createCustom({
  backend: 'webgpu',
  kind: 'tsl',
  graph: ...
})
```

这样既保留高级能力，也不会污染基础公共 API。

## 11. 后处理架构设计

后处理同样必须具备后端感知能力。

### 11.1 公共 API

```ts
engine.effects.enable('outline', { color: '#00d2ff' })
engine.effects.enable('bloom', { intensity: 0.8 })
```

### 11.2 内部映射

- WebGL：传统 `EffectComposer` pass 链
- WebGPU：节点化后处理或专属 post-FX 实现
- fallback：不支持时输出诊断并优雅降级

### 11.3 效果能力声明

每个效果建议声明支持范围：

```ts
{
  id: 'outline',
  supports: ['webgl', 'webgpu'],
  requires: ['postprocessing']
}
```

## 12. 资源管线架构

建议结构：

```text
AssetManager
  LoaderRegistry
  AssetQueueManager
  AssetCacheManager
  AssetPostProcessor
  ModelLoaderManager
  TextureLoaderManager
  CompressionManager
```

各层职责：

- `LoaderRegistry`：按扩展名与 MIME 路由 loader
- `AssetQueueManager`：重试、取消、并发管理
- `AssetCacheManager`：缓存与引用计数
- `AssetPostProcessor`：居中、缩放、法线修复、材质归一化、边界计算
- `CompressionManager`：Draco、KTX2、Meshopt 集成

## 13. 交互架构

建议结构：

```text
InputManager
  -> InteractionManager
    -> SelectionManager
    -> HighlightManager
    -> GizmoManager
```

约束建议：

- DOM 输入监听不要分散到多个 manager
- `InteractionManager` 是唯一拥有 raycasting 的模块
- `SelectionManager` 只消费拾取结果，不重复各自射线检测

## 14. Manager 生命周期约定

建议所有 manager 遵循统一协议：

```ts
export interface IManager {
  init?(): Promise<void> | void
  update?(frame: FrameContext): void
  dispose(): void
}
```

可选扩展协议：

```ts
export interface IResizable {
  resize(width: number, height: number, pixelRatio: number): void
}

export interface ICapabilityAware {
  onCapabilitiesResolved(capabilities: RenderBackendCapabilities): void
}
```

这样可以使启动顺序更稳定，也利于后续插件化。

## 15. 对外引擎 API 建议

```ts
export class CerebroEngine {
  static async create(
    container: string | HTMLElement,
    options?: EngineOptions
  ): Promise<CerebroEngine>

  readonly scene: SceneFacade
  readonly camera: CameraFacade
  readonly render: RenderFacade
  readonly assets: AssetFacade
  readonly materials: MaterialFacade
  readonly interaction: InteractionFacade
  readonly animation: AnimationFacade
  readonly helpers: HelperFacade
  readonly diagnostics: DiagnosticsFacade
  readonly capabilities: EngineCapabilities

  start(): void
  pause(): void
  resume(): void
  resize(): void
  dispose(): void
}
```

相比直接暴露所有内部 manager，更建议通过 facade 暴露稳定 API。

## 16. 从当前代码迁移到 V2 的推荐步骤

### 阶段 1：稳住当前基础层

- 保持现有入口继续可用
- 引入 `ConfigManager`
- 引入类型化事件映射
- 将 controls 从 `CameraManager` 拆出
- 补齐 `ObjectManager`、`TransformManager`、`BoundsManager`

### 阶段 2：引入后端抽象

- 将当前 `RendererManager` 拆为：
  - `RenderBackendManager`
  - `WebGLBackend`
  - `RenderLoopManager`
  - `ViewportManager`
- 先只保留 WebGL 具体实现
- 让现有 manager 开始依赖后端接口而不是具体 renderer

### 阶段 3：引入 WebGPU 启动路径

- 增加 `CapabilityManager`
- 增加 `WebGPUBackend`
- 将引擎启动改为异步工厂
- 支持 `backend: 'auto' | 'webgl' | 'webgpu'`
- fallback 时输出明确诊断

### 阶段 4：重构材质与特效体系

- 引入材质描述层
- 隔离 WebGL-only 的 shader 出口
- 增加 `TSLManager`
- 将后处理拆为按后端实现

### 阶段 5：高级能力

- compute
- storage buffer / storage texture
- WebGPU 粒子
- XR
- physics

## 17. 当前文件到 V2 的映射关系

| 当前文件 | V2 去向 |
| --- | --- |
| `packages/core/src/index.ts` | 拆为 `core/CerebroEngine.ts`、`core/EngineKernel.ts`、`index.ts` |
| `packages/core/src/managers/RendererManager.ts` | 拆为 `render/RenderBackendManager.ts`、`render/RenderLoopManager.ts`、`render/backends/webgl/WebGLBackend.ts` |
| `packages/core/src/managers/CameraManager.ts` | 拆为 `camera/CameraManager.ts` 与 `controls/ControlsManager.ts` |
| `packages/core/src/managers/SceneManager.ts` | 保留职责，迁移到 `scene/SceneManager.ts` |
| `packages/core/src/managers/LightingManager.ts` | 保留并扩展阴影、环境光能力 |
| `packages/core/src/managers/ModelLoaderManager.ts` | 迁移到 `assets/loaders/`，并拆出 registry/cache/compression |
| `packages/core/src/managers/HelperManager.ts` | 保留并逐步扩展 helper 能力 |
| `packages/core/src/utils/EventBus.ts` | 升级为 `events/TypedEventBus.ts` |

## 18. 立即可执行的下一步

如果现在就开始编码，建议先做：

1. `ConfigManager`
2. 类型化事件映射
3. `CameraManager` 与 `ControlsManager` 解耦
4. `RendererManager` 职责拆分
5. `ObjectManager` / `TransformManager` / `BoundsManager`
6. `InteractionManager`
7. `RenderBackendManager` 接口层
8. 引擎改为异步工厂启动
9. WebGPU 能力探测与 fallback 策略

## 19. 需要避免的风险

- 不要把 `WebGLRenderer` 直接暴露到公共 SDK API
- 不要以 `ShaderMaterial` 作为长期跨后端高级材质抽象
- 不要在 fallback 时静默降级
- 不要让每个 manager 各自绑定 DOM 输入事件
- 不要继续把新职责塞进当前 `RendererManager`
- 不要等材质 API 固化以后再回头适配 WebGPU

## 20. 结论

Cerebro3D-SDK V2 应该构建成：

- 一个稳定的引擎门面
- 一个类型化内部事件系统
- 一层渲染后端抽象
- 一套后端无关的 scene/material/interaction 公共 API
- 一条明确隔离的 WebGPU 增强分支

这样可以同时实现：

- 当前 WebGL viewer 继续工作
- SDK 可以按 manager 维度逐步扩展
- WebGPU 不需要重写整个引擎
- TSL、Compute、StorageBuffer、节点后处理等高级能力未来有自然落点

## 21. 关联文档

建议配合以下文档一起使用：

- [threejs-capability-roadmap.md](./threejs-capability-roadmap.md)
- [threejs-full-capability-checklist.md](./threejs-full-capability-checklist.md)
- [cerebro3d-task-plan.md](./cerebro3d-task-plan.md)
