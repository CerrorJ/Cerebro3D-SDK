# Three.js 全能力核对清单

## 1. 文档目的

本文档用于细粒度跟踪 `Cerebro3D-SDK` 对 Three.js 官方能力的覆盖情况。

覆盖范围分为三层：

- Core：Three.js 核心 API 与渲染基础能力
- Addons：官方扩展能力，如 loaders、controls、helpers、postprocessing、modifiers
- Advanced：WebGPU、TSL、Compute、XR、高级平台能力

状态约定：

- `[ ]` 未开始
- `[-]` 部分覆盖
- `[x]` 已覆盖

当前初始状态基于 2026 年 4 月 2 日仓库 `packages/core` 现状评估。

## 2. 引擎运行时与基础设施

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| 引擎生命周期：init/start/pause/resume/dispose | `[-]` | `LifecycleManager` | 目前有 `init` 和 `dispose`，缺少 pause/resume |
| 引擎配置：默认值、合并、运行时更新 | `[ ]` | `ConfigManager` | 目前只有 `dracoPath` |
| 类型化事件系统 | `[ ]` | `TypedEventBus` | 当前 `EventBus` 为 string + `any[]` |
| 诊断与告警体系 | `[ ]` | `DiagnosticsManager` | 暂无统一能力探测和告警输出 |
| 插件机制与钩子系统 | `[ ]` | `PluginManager` | 未实现 |
| 功能开关与后端策略 | `[ ]` | `FeatureFlagManager` | 后续 WebGPU 必需 |

## 3. 场景图与对象系统

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `Scene` 创建与销毁 | `[x]` | `SceneManager` | 已实现基础场景初始化 |
| 背景色 / 纹理 / Cube / HDRI | `[-]` | `SceneEnvironmentManager` | 当前仅支持背景色 |
| `Fog` / `FogExp2` | `[ ]` | `FogManager` | 未实现 |
| 对象 add/remove/clear | `[-]` | `ObjectManager` | 目前直接对 `scene` 操作，无统一管理层 |
| 按 name/id/uuid/tag/path 查询对象 | `[ ]` | `ObjectQueryManager` | 未实现 |
| 分组与层级遍历 | `[ ]` | `HierarchyManager` | 未实现 |
| visible / renderOrder / layers 控制 | `[ ]` | `LayerManager` | 未实现 |
| 变换操作封装 | `[ ]` | `TransformManager` | 暂无统一 API |
| 包围盒 / 包围球 / center / fit | `[-]` | `BoundsManager` | 目前只有模型聚焦相关逻辑 |
| 克隆与实例化辅助 | `[ ]` | `CloneManager` | 未实现 |
| 场景序列化 / `toJSON` | `[ ]` | `SceneSerializer` | 未实现 |

## 4. 数学能力

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| 向量 / 矩阵工具 | `[ ]` | `MathAdapter` | 未封装 |
| Quaternion / Euler 转换 | `[ ]` | `MathAdapter` | 未封装 |
| Ray / Plane / Triangle 工具 | `[ ]` | `GeometryMathManager` | 后续交互和测量需要 |
| Box / Sphere / Frustum 工具 | `[ ]` | `GeometryMathManager` | 后续裁剪和聚焦需要 |
| 曲线工具 | `[ ]` | `CurveManager` | 未实现 |
| 颜色空间与颜色转换 | `[ ]` | `ColorManager` | 未实现 |

## 5. 相机系统

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `PerspectiveCamera` | `[x]` | `CameraManager` | 已实现 |
| `OrthographicCamera` | `[ ]` | `CameraManager` | 未实现 |
| 多相机系统 | `[ ]` | `CameraRigManager` | 未实现 |
| `CubeCamera` | `[ ]` | `SpecialCameraManager` | 未实现 |
| `ArrayCamera` | `[ ]` | `MultiViewportManager` | 未实现 |
| `StereoCamera` | `[ ]` | `SpecialCameraManager` | 未实现 |
| 视角预设：top/front/left/isometric | `[ ]` | `ViewpointManager` | 未实现 |
| fitToObject / fitToScene | `[-]` | `CameraFitManager` | 目前有基础自动聚焦 |
| 相机动画 / flyTo | `[-]` | `CameraAnimationManager` | 目前 GSAP 仅用于自动聚焦 |
| 相机状态保存与恢复 | `[ ]` | `CameraBookmarkManager` | 未实现 |

## 6. 控制器与输入

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `OrbitControls` | `[x]` | `ControlsManager` | 已在 `CameraManager` 内部使用 |
| `MapControls` | `[ ]` | `ControlsManager` | 未实现 |
| `TrackballControls` | `[ ]` | `ControlsManager` | 未实现 |
| `FirstPersonControls` | `[ ]` | `ControlsManager` | 未实现 |
| `FlyControls` | `[ ]` | `ControlsManager` | 未实现 |
| 指针输入抽象 | `[ ]` | `InputManager` | 未实现 |
| 键盘快捷键 | `[ ]` | `InputManager` | 未实现 |
| 触摸手势 | `[ ]` | `GestureManager` | 未实现 |
| 控制模式切换 | `[ ]` | `ControlsManager` | 未实现 |

## 7. 渲染器与后端

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `WebGLRenderer` 初始化 | `[x]` | `RendererManager` | 已实现 |
| antialias / alpha / powerPreference 配置 | `[-]` | `RendererManager` | 目前只配置了 antialias |
| resize / pixelRatio / viewport 管理 | `[-]` | `ViewportManager` | 已有基础 resize 与 pixelRatio |
| before/after render 钩子 | `[-]` | `RenderLoopManager` | 当前仅有 `beforeRender` |
| 渲染暂停与恢复 | `[ ]` | `RenderLoopManager` | 未实现 |
| RenderTarget / 离屏渲染 | `[ ]` | `RenderTargetManager` | 未实现 |
| 截图与图像导出 | `[ ]` | `RenderTargetManager` | 未实现 |
| 色调映射 / 输出色彩空间 / 曝光 | `[ ]` | `ColorManager` | 未实现 |
| 局部裁剪平面 | `[ ]` | `ClippingManager` | 未实现 |
| 后端抽象层 | `[ ]` | `RenderBackendManager` | 支持 WebGPU 的前置条件 |

## 8. WebGPU 与 TSL

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| WebGPU 能力探测 | `[ ]` | `CapabilityManager` | 未实现 |
| `WebGPURenderer` 接入 | `[ ]` | `WebGPUManager` | 未实现 |
| WebGL/WebGPU 回退策略 | `[ ]` | `RenderBackendManager` | 未实现 |
| 异步后端初始化 | `[ ]` | `RenderBackendManager` | 未实现 |
| `three/webgpu` 入口支持 | `[ ]` | `WebGPUManager` | 未实现 |
| TSL / NodeMaterial 抽象 | `[ ]` | `TSLManager` | 未实现 |
| WebGPU 材质管线 | `[ ]` | `WebGPUMaterialManager` | 未实现 |
| Compute 任务 | `[ ]` | `ComputeManager` | 未实现 |
| Storage Buffer | `[ ]` | `GPUBufferManager` | 未实现 |
| Storage Texture | `[ ]` | `GPUTextureManager` | 未实现 |
| WebGPU 后处理 | `[ ]` | `WebGPUPostFXManager` | 未实现 |
| 双后端兼容矩阵 | `[ ]` | `BackendCompatibilityManager` | 未实现 |

## 9. 几何体能力

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| 基础几何体工厂 | `[ ]` | `GeometryFactory` | 未实现 |
| `BufferGeometry` attribute 编辑 | `[ ]` | `GeometryManager` | 未实现 |
| geometry groups / drawRange | `[ ]` | `GeometryManager` | 未实现 |
| 法线 / 切线 / 边界计算 | `[ ]` | `GeometryComputeManager` | 未实现 |
| `ShapeGeometry` / `ExtrudeGeometry` | `[ ]` | `ShapeManager` | 未实现 |
| `TextGeometry` | `[ ]` | `TextGeometryManager` | 未实现 |
| `EdgesGeometry` / `WireframeGeometry` | `[ ]` | `LineGeometryManager` | 未实现 |
| `InstancedMesh` | `[ ]` | `InstancingManager` | 未实现 |
| `SkinnedMesh` | `[ ]` | `SkinningManager` | 未实现 |
| Morph Targets | `[ ]` | `MorphManager` | 未实现 |

## 10. 物体类型

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `Mesh` | `[-]` | `MeshManager` | 当前使用但未统一封装 |
| `Group` | `[-]` | `GroupManager` | 当前通过泛型 `Object3D` 间接使用 |
| `Line` / `LineSegments` | `[ ]` | `LineManager` | 未实现 |
| `Points` | `[ ]` | `PointCloudManager` | 未实现 |
| `Sprite` | `[ ]` | `SpriteManager` | 未实现 |
| `LOD` | `[ ]` | `LODManager` | 未实现 |
| Bone / Skeleton | `[ ]` | `SkeletonManager` | 未实现 |

## 11. 材质系统

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `MeshBasicMaterial` | `[ ]` | `MaterialManager` | 暂无公共材质层 |
| `MeshLambertMaterial` | `[ ]` | `MaterialManager` | 未实现 |
| `MeshPhongMaterial` | `[ ]` | `MaterialManager` | 未实现 |
| `MeshToonMaterial` | `[ ]` | `MaterialManager` | 未实现 |
| `MeshStandardMaterial` | `[-]` | `PBRManager` | 当前仅 STL 回退材质中使用 |
| `MeshPhysicalMaterial` | `[ ]` | `PBRManager` | 未实现 |
| `MeshDepthMaterial` | `[ ]` | `SpecialMaterialManager` | 未实现 |
| `MeshNormalMaterial` | `[ ]` | `SpecialMaterialManager` | 未实现 |
| `ShadowMaterial` | `[ ]` | `ShadowMaterialManager` | 未实现 |
| 线材质 / 点材质 / Sprite 材质 | `[ ]` | `LinePointMaterialManager` | 未实现 |
| `ShaderMaterial` | `[ ]` | `ShaderManager` | 未实现 |
| `RawShaderMaterial` | `[ ]` | `ShaderManager` | 未实现 |
| NodeMaterial / TSL 材质 | `[ ]` | `TSLManager` | 未实现 |
| 材质工厂 / 预设 | `[ ]` | `MaterialFactory` | 未实现 |
| 材质编辑 API | `[ ]` | `MaterialEditor` | 未实现 |

## 12. 纹理系统

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| 基础图片纹理 | `[ ]` | `TextureManager` | 未实现 |
| Cube 纹理 | `[ ]` | `TextureManager` | 未实现 |
| HDR / EXR 纹理 | `[ ]` | `TextureManager` | 未实现 |
| KTX2 / Basis 压缩纹理 | `[ ]` | `CompressedTextureManager` | 未实现 |
| DataTexture | `[ ]` | `DataTextureManager` | 未实现 |
| 3D / Array Texture | `[ ]` | `DataTextureManager` | 未实现 |
| VideoTexture | `[ ]` | `MediaTextureManager` | 未实现 |
| CanvasTexture | `[ ]` | `MediaTextureManager` | 未实现 |
| 纹理变换控制 | `[ ]` | `TextureTransformManager` | 未实现 |
| 纹理缓存与引用策略 | `[ ]` | `TextureManager` | 未实现 |

## 13. 灯光与阴影

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `AmbientLight` | `[x]` | `LightingManager` | 已实现 |
| `DirectionalLight` | `[x]` | `LightingManager` | 已实现 |
| `HemisphereLight` | `[x]` | `LightingManager` | 已实现 |
| `PointLight` | `[ ]` | `LightingManager` | 未实现 |
| `SpotLight` | `[ ]` | `LightingManager` | 未实现 |
| `RectAreaLight` | `[ ]` | `LightingManager` | 未实现 |
| 阴影投射与接收 | `[ ]` | `ShadowManager` | 未实现 |
| 阴影质量预设 | `[ ]` | `ShadowPresetManager` | 未实现 |
| 光源辅助器 | `[ ]` | `LightHelperManager` | 未实现 |
| 环境光照 / PMREM | `[ ]` | `EnvironmentManager` | 未实现 |

## 14. 动画系统

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `Clock` / delta 管理 | `[ ]` | `TimeManager` | 未实现 |
| `AnimationMixer` | `[ ]` | `AnimationManager` | 未实现 |
| clip 播放 / 停止 / 混合 / 淡入淡出 | `[ ]` | `AnimationManager` | 未实现 |
| 骨骼动画 | `[ ]` | `AnimationManager` | 未实现 |
| Morph 动画 | `[ ]` | `AnimationManager` | 未实现 |
| KeyframeTrack 辅助 | `[ ]` | `KeyframeManager` | 未实现 |
| Tween 集成 | `[-]` | `TweenManager` | 当前 GSAP 仅用于相机自动聚焦 |

## 15. 交互、拾取与编辑

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `Raycaster` 拾取 | `[ ]` | `InteractionManager` | 未实现 |
| click / hover / dblclick 事件 | `[ ]` | `InteractionManager` | 未实现 |
| 选择系统 | `[ ]` | `SelectionManager` | 未实现 |
| 高亮 / outline | `[ ]` | `HighlightManager` | 未实现 |
| `TransformControls` | `[ ]` | `GizmoManager` | 未实现 |
| `DragControls` | `[ ]` | `GizmoManager` | 未实现 |
| layer/tag 命中过滤 | `[ ]` | `HitTestManager` | 未实现 |
| 裁剪平面编辑 | `[ ]` | `ClippingManager` | 未实现 |

## 16. 文本、标注与叠加层

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `TextGeometry` | `[ ]` | `TextManager` | 未实现 |
| CSS2D 标签 | `[ ]` | `AnnotationManager` | 未实现 |
| CSS3D 叠加对象 | `[ ]` | `Overlay3DManager` | 未实现 |
| Sprite 标签 / 图标 | `[ ]` | `SpriteManager` | 未实现 |
| 距离 / 角度 / 面积测量 | `[ ]` | `MeasurementManager` | 未实现 |
| HUD / 屏幕叠加层 | `[ ]` | `HUDManager` | 未实现 |

## 17. 音频系统

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `AudioListener` | `[ ]` | `AudioManager` | 未实现 |
| 全局 `Audio` | `[ ]` | `AudioManager` | 未实现 |
| `PositionalAudio` | `[ ]` | `AudioSpatialManager` | 未实现 |
| `AudioLoader` | `[ ]` | `AudioAssetManager` | 未实现 |
| 音频状态控制 API | `[ ]` | `AudioManager` | 未实现 |

## 18. 资源加载、压缩与资源管线

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `GLTFLoader` | `[x]` | `ModelLoaderManager` | 已实现 |
| `DRACOLoader` | `[x]` | `CompressionManager` | 当前集成在模型加载器中 |
| `FBXLoader` | `[x]` | `ModelLoaderManager` | 已实现 |
| `OBJLoader` | `[x]` | `ModelLoaderManager` | 已实现 |
| `STLLoader` | `[x]` | `ModelLoaderManager` | 已实现 |
| `KTX2Loader` | `[ ]` | `CompressionManager` | 未实现 |
| Meshopt 解码集成 | `[ ]` | `CompressionManager` | 未实现 |
| `MTLLoader` | `[ ]` | `AssetLoaderManager` | 未实现 |
| `PLYLoader` | `[ ]` | `AssetLoaderManager` | 未实现 |
| `SVGLoader` | `[ ]` | `AssetLoaderManager` | 未实现 |
| `ColladaLoader` | `[ ]` | `AssetLoaderManager` | 未实现 |
| `3DMLoader` / `AMFLoader` / `3MFLoader` | `[ ]` | `AssetLoaderManager` | 未实现 |
| `USDZLoader` / USD 系列 | `[ ]` | `AssetLoaderManager` | 未实现 |
| `RGBELoader` / `EXRLoader` | `[ ]` | `TextureManager` | 未实现 |
| 加载队列 / 取消 / 重试 | `[ ]` | `AssetQueueManager` | 未实现 |
| 按后缀分发 Loader | `[ ]` | `LoaderRegistry` | 未实现 |
| 资源缓存与引用计数 | `[ ]` | `AssetCacheManager` | 未实现 |
| 资源后处理 | `[ ]` | `AssetPostProcessor` | 未实现 |

## 19. 导出能力

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `GLTFExporter` | `[ ]` | `ExporterManager` | 未实现 |
| OBJ 导出 | `[ ]` | `ExporterManager` | 未实现 |
| 场景快照导出 | `[ ]` | `ExporterManager` | 未实现 |
| Canvas / 图像导出 | `[ ]` | `ExporterManager` | 未实现 |
| 配置 / 场景 JSON 导出 | `[ ]` | `SceneSerializer` | 未实现 |

## 20. 后处理

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| Composer 管线 | `[ ]` | `PostProcessingManager` | 未实现 |
| RenderPass | `[ ]` | `PostProcessingManager` | 未实现 |
| FXAA / SMAA | `[ ]` | `PostProcessingManager` | 未实现 |
| Bloom | `[ ]` | `PostProcessingManager` | 未实现 |
| Outline | `[ ]` | `PostProcessingManager` | 未实现 |
| SSAO | `[ ]` | `PostProcessingManager` | 未实现 |
| DOF / Bokeh | `[ ]` | `PostProcessingManager` | 未实现 |
| LUT / 调色 | `[ ]` | `ColorGradingManager` | 未实现 |
| WebGPU 后处理 | `[ ]` | `WebGPUPostFXManager` | 未实现 |

## 21. Helpers、调试与检查器

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| `GridHelper` | `[x]` | `HelperManager` | 已实现 |
| `AxesHelper` | `[x]` | `HelperManager` | 已实现 |
| `BoxHelper` | `[ ]` | `HelperManager` | 未实现 |
| `CameraHelper` | `[ ]` | `HelperManager` | 未实现 |
| `DirectionalLightHelper` / `SpotLightHelper` | `[ ]` | `HelperManager` | 未实现 |
| `SkeletonHelper` | `[ ]` | `HelperManager` | 未实现 |
| Stats 面板 | `[ ]` | `StatsManager` | 未实现 |
| 调试 GUI | `[ ]` | `DebugPanelManager` | 未实现 |
| 场景检查器 | `[ ]` | `InspectorManager` | 未实现 |
| 性能诊断 | `[ ]` | `PerformanceProfiler` | 未实现 |

## 22. 性能优化

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| 自适应 pixelRatio | `[-]` | `PerformanceManager` | 当前仅限制上限，没有策略层 |
| 按需渲染 | `[ ]` | `PerformanceManager` | 未实现 |
| 静态场景冻结 | `[ ]` | `SceneOptimizationManager` | 未实现 |
| LOD 策略 | `[ ]` | `LODManager` | 未实现 |
| Instancing 策略 | `[ ]` | `InstancingManager` | 未实现 |
| Geometry merge / batching | `[ ]` | `GeometryOptimizationManager` | 未实现 |
| 纹理压缩策略 | `[ ]` | `TextureOptimizationManager` | 未实现 |
| drawCalls / triangles / memory 监控 | `[ ]` | `PerformanceProfiler` | 未实现 |
| GPU 驱动优化 | `[ ]` | `GPUDrivenOptimizationManager` | 未实现 |

## 23. XR 与平台适配

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| WebXR Session 集成 | `[ ]` | `XRManager` | 未实现 |
| VR 控制器 | `[ ]` | `XRVRManager` | 未实现 |
| AR Hit Test / Anchors | `[ ]` | `XRARManager` | 未实现 |
| 设备能力策略 | `[ ]` | `PlatformAdapter` | 未实现 |
| HiDPI / Mobile 适配 | `[ ]` | `PlatformAdapter` | 未实现 |
| 离线 / PWA 资源复用 | `[ ]` | `OfflineManager` | 未实现 |

## 24. 物理与仿真

| 检查项 | 状态 | 建议模块 | 说明 |
| --- | --- | --- | --- |
| 物理引擎适配层 | `[ ]` | `PhysicsManager` | 未实现 |
| 碰撞体生成 | `[ ]` | `PhysicsColliderManager` | 未实现 |
| 刚体同步 | `[ ]` | `PhysicsSyncManager` | 未实现 |
| 物理查询 | `[ ]` | `PhysicsQueryManager` | 未实现 |

## 25. 建议验收门槛

要称得上具备广义覆盖能力，建议至少满足以下门槛：

- Viewer 阶段：
  - WebGL 稳定可用
  - scene/object/camera/input/loading/lighting/interaction 打通
- Scene SDK 阶段：
  - materials/textures/environment/shadow/selection/highlight/postprocessing 可用
- Dual Backend 阶段：
  - WebGL + WebGPU 启动
  - 自动回退
  - TSL 路线可用
  - WebGPU 专属能力隔离清晰
- Platform 阶段：
  - export、annotation、measurement、performance diagnostics 完成
- Advanced 阶段：
  - compute、XR、physics、GPU-driven optimization 完成

## 26. 关联文档

建议配合以下文档一起使用：

- [threejs-capability-roadmap.md](./threejs-capability-roadmap.md)
- [cerebro3d-architecture-v2.md](./cerebro3d-architecture-v2.md)
- [cerebro3d-task-plan.md](./cerebro3d-task-plan.md)
