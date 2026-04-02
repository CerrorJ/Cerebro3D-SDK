# Cerebro3D-SDK Three.js 全能力规划

## 1. 规划目标

本文档用于从 SDK 视角，系统梳理 Three.js 可纳入封装的能力边界，并给出适合 `Cerebro3D-SDK` 的模块分层与落地顺序。

这份版本和上一版不同：

- 目标是尽量覆盖 Three.js 的完整能力版图
- 不只覆盖 WebGL，也纳入 WebGPU 能力线
- 不只覆盖常用业务能力，也覆盖高级渲染、动画、资源、XR、音频、工具链和实验性方向

需要说明的是，Three.js 官方既包含核心 API，也包含 `addons/examples` 体系，因此“全面覆盖”应分为三层：

- 核心层：Three.js 核心对象与渲染体系
- 扩展层：官方 addons，如 loaders、controls、postprocessing、helpers、modifiers
- 前沿层：WebGPU、TSL、Compute、XR、高级后处理与平台能力

## 2. 当前项目已具备的能力

当前 `packages/core` 已完成的基础能力如下：

- 引擎门面：`CerebroEngine`
- 场景初始化：`SceneManager`
- 相机与轨道控制：`CameraManager`
- WebGL 渲染器初始化与渲染循环：`RendererManager`
- 基础灯光系统与模型自适应补光：`LightingManager`
- 模型加载：`GLTF/GLB`、`FBX`、`OBJ`、`STL`
- Draco 解码：`DRACOLoader`
- 开发辅助器：`GridHelper`、`AxesHelper`
- 事件机制：`EventBus`
- 模型加载后的自动聚焦联动

当前阶段已经具备“基础模型浏览器底座”，但距离“全面覆盖的 3D SDK”还有较大空间。

## 3. 能力覆盖口径

为了避免“规划看起来全，实际遗漏关键域”，后续建议按以下口径判断是否覆盖完整：

### 3.1 必须覆盖的官方核心域

- Core / Object3D / Scene Graph
- Math
- Cameras
- Renderers
- Materials
- Textures
- Geometries / BufferGeometry
- Lights / Shadows
- Objects
- Animation
- Audio
- Loaders / Exporters
- Helpers
- Constants / Color Management / Fog / Clipping
- Raycasting / Interaction
- Render Targets / Offscreen / Multipass
- WebXR

### 3.2 必须覆盖的官方扩展域

- Controls
- Postprocessing
- Environments / PMREM / HDR
- Modifiers
- Lines
- CSS2D / CSS3D
- Text / Font / Curves / Extrude
- Compression / Texture formats
- Advanced Loaders / Exporters

### 3.3 必须覆盖的 WebGPU 域

- `WebGPURenderer`
- WebGPU backend 抽象
- TSL / NodeMaterial 体系
- Compute 能力
- Storage Buffer / Storage Texture
- WebGPU Post Processing
- WebGPU 资源绑定与数据通道
- WebGPU 与 WebGL 双后端兼容策略

## 4. Three.js 全能力地图

以下按 SDK 封装视角，对能力进行尽量完整的覆盖梳理。

### 4.1 核心对象与场景图

| 能力域       | 关键内容                                       | 建议模块                         | 优先级 |
| ------------ | ---------------------------------------------- | -------------------------------- | ------ |
| 生命周期     | init、start、pause、resume、destroy            | `LifecycleManager`               | P0     |
| 配置系统     | 默认配置、运行时更新、深合并、环境配置         | `ConfigManager`                  | P0     |
| 引擎内核     | 核心实例、上下文注册、子系统协调               | `EngineManager`                  | P0     |
| 场景图容器   | `Scene`、`Object3D`、`Group`                   | `SceneManager` / `ObjectManager` | P0     |
| 对象查找     | 按 id、uuid、name、tag、path 查询              | `ObjectQueryManager`             | P0     |
| 层级管理     | parent/children、层级树、可见性继承            | `HierarchyManager`               | P0     |
| 图层系统     | `Layers`、渲染层、交互层、选择层               | `LayerManager`                   | P1     |
| 变换系统     | `position/rotation/quaternion/scale/matrix`    | `TransformManager`               | P0     |
| 包围体系统   | `Box3`、`Sphere`、中心点、尺寸、fit            | `BoundsManager`                  | P0     |
| 场景环境属性 | background、environment、fog、overrideMaterial | `SceneEnvironmentManager`        | P1     |
| 序列化       | `toJSON`、快照、场景配置导入导出               | `SceneSerializer`                | P2     |

### 4.2 数学基础层

| 能力域     | 关键内容                                          | 建议模块              | 优先级 |
| ---------- | ------------------------------------------------- | --------------------- | ------ |
| 向量矩阵   | `Vector2/3/4`、`Matrix3/4`、`Euler`、`Quaternion` | `MathAdapter`         | P1     |
| 几何数学   | `Plane`、`Ray`、`Triangle`、`Box2/3`、`Sphere`    | `GeometryMathManager` | P1     |
| 插值与曲线 | `Spline`、`Curve`、`CatmullRom`、`NURBS`          | `CurveManager`        | P2     |
| 颜色空间   | `Color`、颜色转换、色域管理                       | `ColorManager`        | P1     |
| 随机与采样 | 噪声、分布采样、方向采样                          | `SamplingUtils`       | P3     |

### 4.3 相机与视角体系

| 能力域         | 关键内容                                  | 建议模块                 | 优先级 |
| -------------- | ----------------------------------------- | ------------------------ | ------ |
| 相机类型       | `PerspectiveCamera`、`OrthographicCamera` | `CameraManager`          | P0     |
| 多相机         | 主相机、副相机、预览相机、最小地图相机    | `CameraRigManager`       | P1     |
| 阵列相机       | `ArrayCamera`、多视口                     | `MultiViewportManager`   | P2     |
| 特殊相机       | `CubeCamera`、`StereoCamera`              | `SpecialCameraManager`   | P2     |
| 视角预设       | top/front/left/right/isometric/reset      | `ViewpointManager`       | P1     |
| 自动聚焦       | fitToObject、fitToScene、边界推算         | `CameraFitManager`       | P0     |
| 相机动画       | flyTo、lookAt、path、巡航                 | `CameraAnimationManager` | P1     |
| 相机状态持久化 | 视角保存、恢复、书签                      | `CameraBookmarkManager`  | P2     |

### 4.4 控制器与输入体系

| 能力域        | 关键内容                             | 建议模块          | 优先级 |
| ------------- | ------------------------------------ | ----------------- | ------ |
| 轨道控制      | `OrbitControls`                      | `ControlsManager` | P0     |
| 地图控制      | `MapControls`                        | `ControlsManager` | P1     |
| 第一人称/飞行 | `FirstPersonControls`、`FlyControls` | `ControlsManager` | P2     |
| 轨迹球控制    | `TrackballControls`                  | `ControlsManager` | P2     |
| 指针输入      | mouse、pointer、touch、wheel         | `InputManager`    | P0     |
| 键盘输入      | hotkey、组合键、快捷命令             | `InputManager`    | P1     |
| 手势适配      | 移动端缩放、双指、长按               | `GestureManager`  | P1     |

### 4.5 渲染后端体系

| 能力域        | 关键内容                                    | 建议模块                | 优先级 |
| ------------- | ------------------------------------------- | ----------------------- | ------ |
| WebGL 渲染器  | `WebGLRenderer` 初始化、参数、上下文管理    | `RendererManager`       | P0     |
| WebGPU 渲染器 | `WebGPURenderer`、adapter/device 初始化策略 | `RenderBackendManager`  | P1     |
| 后端抽象      | WebGL/WebGPU 双后端统一入口                 | `RenderBackendManager`  | P1     |
| 渲染循环      | tick、beforeRender、afterRender、fixedTick  | `RenderLoopManager`     | P0     |
| 视口与尺寸    | resize、viewport、scissor、pixelRatio       | `ViewportManager`       | P0     |
| 渲染能力探测  | WebGL 扩展、WebGPU 可用性、降级策略         | `CapabilityManager`     | P1     |
| 离屏渲染      | renderTarget、截图、纹理输出                | `RenderTargetManager`   | P2     |
| 多通道渲染    | multipass、buffer ping-pong、deferred 预研  | `RenderPipelineManager` | P3     |

### 4.6 WebGPU 专项能力

| 能力域          | 关键内容                                | 建议模块                      | 优先级 |
| --------------- | --------------------------------------- | ----------------------------- | ------ |
| WebGPU 启动策略 | 能力探测、adapter/device 请求、fallback | `WebGPUManager`               | P1     |
| TSL / Nodes     | `NodeMaterial`、TSL 表达式、节点图能力  | `TSLManager`                  | P1     |
| WebGPU 材质     | WebGPU 下材质构建、节点复用、兼容封装   | `WebGPUMaterialManager`       | P1     |
| Compute         | 计算任务、粒子更新、数据预处理          | `ComputeManager`              | P2     |
| Storage Buffer  | `StorageBufferAttribute`、GPU 数据通道  | `GPUBufferManager`            | P2     |
| Storage Texture | `StorageTexture`、写入纹理、生成纹理    | `GPUTextureManager`           | P2     |
| Indirect Draw   | `BufferGeometry.indirect`、间接绘制     | `GPUDrivenRenderManager`      | P3     |
| WebGPU 后处理   | 节点化后处理链                          | `WebGPUPostFXManager`         | P2     |
| 双后端兼容      | API 统一、功能隔离、降级到 WebGL        | `BackendCompatibilityManager` | P1     |

### 4.7 Scene / Fog / Environment

| 能力域   | 关键内容                  | 建议模块                  | 优先级 |
| -------- | ------------------------- | ------------------------- | ------ |
| 背景管理 | 纯色、纹理、Cube、HDRI    | `SceneEnvironmentManager` | P1     |
| 雾效系统 | `Fog`、`FogExp2`          | `FogManager`              | P2     |
| 环境贴图 | PMREM、IBL、反射/折射环境 | `EnvironmentManager`      | P1     |
| 天空系统 | skybox、procedural sky    | `SkyManager`              | P2     |
| 场景预设 | 展厅、工业、室外、夜景    | `ScenePresetManager`      | P1     |

### 4.8 几何与网格体系

| 能力域         | 关键内容                                        | 建议模块                 | 优先级 |
| -------------- | ----------------------------------------------- | ------------------------ | ------ |
| 基础几何体     | Box、Sphere、Plane、Cylinder、Cone、Torus、Ring | `GeometryFactory`        | P1     |
| Shape/Extrude  | `ShapeGeometry`、`ExtrudeGeometry`              | `ShapeManager`           | P2     |
| Text 几何      | `TextGeometry`、字体加载                        | `TextGeometryManager`    | P2     |
| BufferGeometry | attribute、index、groups、drawRange             | `GeometryManager`        | P1     |
| 计算能力       | 法线、切线、边界、顶点重算                      | `GeometryComputeManager` | P1     |
| 网格实例化     | `InstancedMesh`                                 | `InstancingManager`      | P2     |
| 骨骼网格       | `SkinnedMesh`、骨骼绑定                         | `SkinningManager`        | P2     |
| Morph 目标     | `morphTargetInfluences`                         | `MorphManager`           | P2     |
| 线框与边线     | `EdgesGeometry`、`WireframeGeometry`            | `LineGeometryManager`    | P2     |

### 4.9 物体类型体系

| 能力域              | 关键内容               | 建议模块            | 优先级 |
| ------------------- | ---------------------- | ------------------- | ------ |
| Mesh                | 标准网格对象           | `MeshManager`       | P0     |
| Line / LineSegments | 线对象体系             | `LineManager`       | P2     |
| Points              | 点云对象               | `PointCloudManager` | P2     |
| Sprite              | 精灵对象、热点、广告牌 | `SpriteManager`     | P2     |
| Bone                | 骨骼对象               | `SkeletonManager`   | P2     |
| LOD                 | `LOD` 分级显示         | `LODManager`        | P2     |
| Group               | 组合物体               | `GroupManager`      | P1     |

### 4.10 材质体系

| 能力域         | 关键内容                                           | 建议模块                   | 优先级 |
| -------------- | -------------------------------------------------- | -------------------------- | ------ |
| 基础材质       | `MeshBasicMaterial`                                | `MaterialManager`          | P1     |
| 传统光照材质   | Lambert、Phong、Toon                               | `MaterialManager`          | P1     |
| PBR 材质       | Standard、Physical                                 | `PBRManager`               | P1     |
| 深度与法线材质 | `MeshDepthMaterial`、`MeshNormalMaterial`          | `SpecialMaterialManager`   | P2     |
| 阴影材质       | `ShadowMaterial`                                   | `ShadowMaterialManager`    | P2     |
| 线/点材质      | `LineBasicMaterial`、`PointsMaterial`、sprite 材质 | `LinePointMaterialManager` | P2     |
| 原生着色材质   | `ShaderMaterial`、`RawShaderMaterial`              | `ShaderManager`            | P2     |
| 节点材质       | NodeMaterial / TSL                                 | `TSLManager`               | P1     |
| 材质工厂       | 默认材质预设、批量替换、类型切换                   | `MaterialFactory`          | P1     |
| 材质编辑器     | 颜色、透明、金属度、粗糙度、双面、裁剪             | `MaterialEditor`           | P1     |

### 4.11 纹理与图像资源体系

| 能力域   | 关键内容                                      | 建议模块                   | 优先级 |
| -------- | --------------------------------------------- | -------------------------- | ------ |
| 基础纹理 | `TextureLoader`、图片纹理                     | `TextureManager`           | P1     |
| 立方纹理 | `CubeTextureLoader`                           | `TextureManager`           | P1     |
| HDR/EXR  | `RGBELoader`、`EXRLoader`                     | `TextureManager`           | P1     |
| 压缩纹理 | `KTX2Loader`、Basis 压缩                      | `CompressedTextureManager` | P2     |
| 数据纹理 | `DataTexture`、`DataArrayTexture`、3D Texture | `DataTextureManager`       | P2     |
| 视频纹理 | `VideoTexture`                                | `MediaTextureManager`      | P2     |
| 画布纹理 | `CanvasTexture`                               | `MediaTextureManager`      | P2     |
| 外部纹理 | 外部图像源、GPU 外部资源                      | `ExternalTextureManager`   | P3     |
| 纹理变换 | repeat、offset、rotation、colorSpace          | `TextureTransformManager`  | P1     |

### 4.12 灯光、阴影与全局照明

| 能力域       | 关键内容                                 | 建议模块                | 优先级 |
| ------------ | ---------------------------------------- | ----------------------- | ------ |
| 基础光源     | Ambient、Directional、Hemisphere         | `LightingManager`       | P0     |
| 点光/聚光    | PointLight、SpotLight                    | `LightingManager`       | P1     |
| 面光源       | `RectAreaLight`                          | `LightingManager`       | P2     |
| 光源辅助器   | Directional/Spot/Point helpers           | `LightHelperManager`    | P2     |
| 阴影系统     | cast/receive、shadowMapType、bias、range | `ShadowManager`         | P1     |
| 阴影质量预设 | low/medium/high/cinematic                | `ShadowPresetManager`   | P1     |
| 光照预设     | 展厅、室外、工业、摄影棚                 | `LightingPresetManager` | P1     |
| 物理正确光照 | 曝光、强度规范、tone mapping 协同        | `LightingPolicyManager` | P2     |

### 4.13 动画与时间系统

| 能力域     | 关键内容                            | 建议模块                     | 优先级 |
| ---------- | ----------------------------------- | ---------------------------- | ------ |
| 时钟系统   | `Clock`、delta、时间缩放            | `TimeManager`                | P1     |
| 动画混合器 | `AnimationMixer`、clip、action      | `AnimationManager`           | P1     |
| 骨骼动画   | Skeletal Animation                  | `AnimationManager`           | P2     |
| Morph 动画 | blend shape                         | `AnimationManager`           | P2     |
| 关键帧轨道 | position、quaternion、color、number | `KeyframeManager`            | P2     |
| 补间动画   | GSAP / tween 统一接入               | `TweenManager`               | P1     |
| 程序动画   | 逐帧驱动、脚本动画                  | `ProceduralAnimationManager` | P2     |

### 4.14 交互与拾取体系

| 能力域   | 关键内容                            | 建议模块                  | 优先级 |
| -------- | ----------------------------------- | ------------------------- | ------ |
| 射线拾取 | `Raycaster`、click、hover、dblclick | `InteractionManager`      | P0     |
| 选择系统 | 单选、多选、框选、反选              | `SelectionManager`        | P1     |
| 高亮系统 | outline、发光、材质染色             | `HighlightManager`        | P1     |
| 变换工具 | `TransformControls`                 | `GizmoManager`            | P1     |
| 拖拽工具 | `DragControls`                      | `GizmoManager`            | P2     |
| 裁剪工具 | `ClippingPlane` 交互                | `ClippingManager`         | P2     |
| 事件分发 | object 级、scene 级、全局级事件     | `InteractionEventManager` | P1     |
| 命中过滤 | layer、tag、predicate 过滤          | `HitTestManager`          | P1     |

### 4.15 文本、标注与 UI 叠加

| 能力域   | 关键内容                             | 建议模块             | 优先级 |
| -------- | ------------------------------------ | -------------------- | ------ |
| 2D 标注  | CSS2D 标签                           | `AnnotationManager`  | P2     |
| 3D DOM   | CSS3D 对象                           | `Overlay3DManager`   | P2     |
| 文本系统 | 文本精灵、TextGeometry、SDF 文字预研 | `TextManager`        | P2     |
| 尺寸标注 | 距离、角度、面积测量                 | `MeasurementManager` | P2     |
| HUD      | 屏幕固定 UI 层                       | `HUDManager`         | P2     |

### 4.16 音频体系

| 能力域   | 关键内容                     | 建议模块              | 优先级 |
| -------- | ---------------------------- | --------------------- | ------ |
| 全局音频 | `AudioListener`、`Audio`     | `AudioManager`        | P2     |
| 空间音频 | `PositionalAudio`            | `AudioSpatialManager` | P2     |
| 音频加载 | `AudioLoader`                | `AudioAssetManager`   | P2     |
| 音频控制 | 播放、暂停、循环、音量、衰减 | `AudioManager`        | P2     |

### 4.17 资源加载与导出体系

| 能力域         | 关键内容                                               | 建议模块             | 优先级 |
| -------------- | ------------------------------------------------------ | -------------------- | ------ |
| 核心模型加载   | glTF/glb、fbx、obj、stl                                | `ModelLoaderManager` | P0     |
| 扩展模型加载   | ply、collada、3ds、amf、3mf、vtk、usd/usdz、bvh、gcode | `AssetLoaderManager` | P2     |
| 材质与场景加载 | mtl、lwo、vox、svg、ttf、font                          | `AssetLoaderManager` | P2     |
| 压缩与解码     | Draco、KTX2、Meshopt                                   | `CompressionManager` | P1     |
| 统一加载器     | manifest、loader registry、按后缀派发                  | `LoaderRegistry`     | P1     |
| 队列加载       | 批量加载、优先级、取消、重试                           | `AssetQueueManager`  | P1     |
| 缓存           | 缓存池、引用计数、自动释放                             | `AssetCacheManager`  | P1     |
| 资源预处理     | 居中、缩放、法线、材质替换、单位换算                   | `AssetPostProcessor` | P1     |
| 导出           | `GLTFExporter`、OBJ、截图、场景快照                    | `ExporterManager`    | P2     |

### 4.18 后处理与视觉效果

| 能力域           | 关键内容                           | 建议模块                 | 优先级 |
| ---------------- | ---------------------------------- | ------------------------ | ------ |
| 通用后处理       | composer、render pass、effect pass | `PostProcessingManager`  | P1     |
| 基础效果         | FXAA、SMAA、Tone、Gamma            | `PostProcessingManager`  | P1     |
| 视觉增强         | Bloom、Outline、DOF、SSAO、Bokeh   | `PostProcessingManager`  | P1     |
| 屏幕空间高级效果 | SSR、MotionBlur、GodRay            | `AdvancedEffectsManager` | P3     |
| 颜色风格         | LUT、曝光、对比度、色调映射        | `ColorGradingManager`    | P2     |
| WebGPU 后处理    | 节点后处理、TSL 后处理链           | `WebGPUPostFXManager`    | P2     |

### 4.19 粒子、程序化与高级图形

| 能力域      | 关键内容                        | 建议模块                    | 优先级 |
| ----------- | ------------------------------- | --------------------------- | ------ |
| Points 粒子 | 点粒子、sprite 粒子             | `ParticleManager`           | P2     |
| GPU 粒子    | compute 驱动粒子                | `GPUParticleManager`        | P3     |
| 程序化网格  | 噪声地形、动态表面              | `ProceduralGeometryManager` | P3     |
| 程序化着色  | shader 图案、扫描、波纹、热力图 | `ProceduralFXManager`       | P3     |

### 4.20 Helpers / Debug / Inspector

| 能力域     | 关键内容                                    | 建议模块             | 优先级 |
| ---------- | ------------------------------------------- | -------------------- | ------ |
| 基础辅助器 | Grid、Axes                                  | `HelperManager`      | P0     |
| 调试辅助器 | Box、Camera、Light、Skeleton、Plane helpers | `HelperManager`      | P1     |
| 统计面板   | FPS、drawCalls、memory、triangles           | `StatsManager`       | P1     |
| 调试 GUI   | lil-gui 参数调试                            | `DebugPanelManager`  | P2     |
| 检查器     | 场景树、材质树、纹理树、动画树              | `InspectorManager`   | P2     |
| 日志诊断   | warning、capability report、perf report     | `DiagnosticsManager` | P1     |

### 4.21 性能优化体系

| 能力域       | 关键内容                                          | 建议模块                       | 优先级 |
| ------------ | ------------------------------------------------- | ------------------------------ | ------ |
| 渲染优化     | pixelRatio、自适应帧率、按需渲染                  | `PerformanceManager`           | P1     |
| 场景优化     | 冻结静态对象、visibility、layer culling           | `SceneOptimizationManager`     | P2     |
| 几何优化     | instancing、merge、LOD                            | `GeometryOptimizationManager`  | P2     |
| 纹理优化     | 压缩、尺寸降级、懒加载                            | `TextureOptimizationManager`   | P2     |
| 资源监控     | draw calls、triangles、textures、GPU memory       | `PerformanceProfiler`          | P1     |
| GPU 驱动优化 | storage buffer、indirect draw、compute preprocess | `GPUDrivenOptimizationManager` | P3     |

### 4.22 XR / 多平台

| 能力域     | 关键内容                     | 建议模块          | 优先级 |
| ---------- | ---------------------------- | ----------------- | ------ |
| WebXR 基础 | `renderer.xr`、session 管理  | `XRManager`       | P3     |
| VR         | 头显渲染、控制器             | `XRVRManager`     | P3     |
| AR         | hit test、anchor、AR session | `XRARManager`     | P3     |
| 多端适配   | PC、Mobile、Pad、HiDPI       | `PlatformAdapter` | P1     |
| 离线预览   | PWA、缓存预览、资源复用      | `OfflineManager`  | P3     |

### 4.23 物理与仿真集成

| 能力域       | 关键内容                        | 建议模块                 | 优先级 |
| ------------ | ------------------------------- | ------------------------ | ------ |
| 刚体物理     | rapier、cannon-es、ammo.js 接入 | `PhysicsManager`         | P3     |
| 碰撞体       | box/sphere/mesh collider        | `PhysicsColliderManager` | P3     |
| 同步机制     | scene object <-> rigidbody sync | `PhysicsSyncManager`     | P3     |
| 触发器与射线 | trigger、physics raycast        | `PhysicsQueryManager`    | P3     |

## 5. WebGPU 专项规划

如果你们明确要求“也要支持到 WebGPU”，建议从一开始就按“双后端架构”设计，而不是先把 WebGL 写死后面再重构。

### 5.1 架构建议

- 对外暴露统一渲染接口，不直接把 `WebGLRenderer` 写死到业务层
- `RendererManager` 上层只依赖 `IRenderBackend`
- 下层实现分为：
  - `WebGLBackend`
  - `WebGPUBackend`
- WebGPU 不可用时自动降级到 WebGL

### 5.2 WebGPU 重点差异

- 不能只沿用旧的 `ShaderMaterial` 思路，要规划 TSL / NodeMaterial 线路
- 后处理不能完全依赖旧式 WebGL EffectComposer 生态
- 需要预留 GPU 数据缓冲、Compute、StorageTexture 等抽象
- 材质、后处理、特效需要区分“WebGL 通用实现”和“WebGPU 增强实现”

### 5.3 推荐模块拆分

- `RenderBackendManager`
- `WebGPUManager`
- `TSLManager`
- `WebGPUMaterialManager`
- `ComputeManager`
- `GPUBufferManager`
- `GPUTextureManager`
- `WebGPUPostFXManager`
- `BackendCompatibilityManager`

### 5.4 WebGPU 里程碑建议

#### Milestone W1: 可启动

- WebGPU 可用性检测
- `WebGPURenderer` 初始化
- 基础场景渲染
- 与 WebGL 统一生命周期

#### Milestone W2: 可业务使用

- 标准材质映射
- HDR 环境
- 阴影与灯光策略
- 纹理/模型加载兼容
- 双后端自动切换

#### Milestone W3: 发挥 WebGPU 优势

- TSL 材质体系
- 节点后处理
- Compute 粒子或 GPU 数据预处理
- Storage Buffer / Storage Texture

## 6. 推荐 SDK 模块分层

### 6.1 Core

- `CerebroEngine`
- `EngineManager`
- `LifecycleManager`
- `ConfigManager`
- `EventBus`
- `DiagnosticsManager`

### 6.2 Scene

- `SceneManager`
- `ObjectManager`
- `ObjectQueryManager`
- `HierarchyManager`
- `TransformManager`
- `BoundsManager`
- `LayerManager`
- `SceneSerializer`

### 6.3 Render

- `RendererManager`
- `RenderBackendManager`
- `RenderLoopManager`
- `ViewportManager`
- `CapabilityManager`
- `RenderTargetManager`

### 6.4 Camera And Controls

- `CameraManager`
- `CameraRigManager`
- `CameraFitManager`
- `CameraAnimationManager`
- `ControlsManager`
- `InputManager`

### 6.5 Asset

- `ModelLoaderManager`
- `AssetLoaderManager`
- `LoaderRegistry`
- `AssetQueueManager`
- `AssetCacheManager`
- `AssetPostProcessor`
- `CompressionManager`
- `ExporterManager`

### 6.6 Material And Texture

- `MaterialManager`
- `MaterialFactory`
- `MaterialEditor`
- `PBRManager`
- `TextureManager`
- `CompressedTextureManager`
- `EnvironmentManager`

### 6.7 Interaction

- `InteractionManager`
- `SelectionManager`
- `HighlightManager`
- `GizmoManager`
- `InteractionEventManager`
- `HitTestManager`

### 6.8 Animation

- `TimeManager`
- `AnimationManager`
- `TweenManager`
- `ProceduralAnimationManager`

### 6.9 Visual FX

- `PostProcessingManager`
- `ColorGradingManager`
- `ParticleManager`
- `AdvancedEffectsManager`
- `WebGPUPostFXManager`

### 6.10 Debug And Tooling

- `HelperManager`
- `StatsManager`
- `DebugPanelManager`
- `InspectorManager`
- `PerformanceProfiler`

### 6.11 Advanced

- `TSLManager`
- `WebGPUMaterialManager`
- `ComputeManager`
- `GPUBufferManager`
- `GPUTextureManager`
- `XRManager`
- `PhysicsManager`

## 7. 推荐落地顺序

### P0: 做出稳定 Viewer/Scene SDK

- 生命周期与配置
- Scene/Object/Transform/Bounds
- Camera/Orbit/Input
- WebGL Renderer/Loop/Resize
- 模型加载、缓存、预处理基础版
- Interaction/Raycast
- Lighting/Helper

### P1: 做出可接业务项目的 SDK

- Material/Texture/PBR
- HDR/Environment/Shadow
- Selection/Highlight/Gizmo
- Animation/Time/Tween
- PostProcessing
- RenderBackend 抽象
- WebGPU 基础启动与兼容

### P2: 做出专业可视化平台能力

- Export/Serialize
- Annotation/Measurement/CSS2D/CSS3D
- Geometry/Instancing/LOD
- CompressedTexture/KTX2/Meshopt
- WebGPU 后处理与 GPU 数据通路
- Audio
- Inspector

### P3: 做出高阶图形平台

- Compute
- GPU 粒子
- XR
- Physics
- 程序化几何与高级特效

## 8. 结合当前仓库的优先建议

你们当前最值得先补的不是“继续堆更多 loader”，而是先为全能力扩展打底：

1. 引入 `ConfigManager`
   - 统一 renderer、camera、controls、assets、debug 配置

2. 拆分 `RendererManager`
   - 从现在的 WebGL 具体实现，抽成可兼容 WebGPU 的后端接口

3. 新增 `ObjectManager`、`TransformManager`、`BoundsManager`
   - 先补齐场景图基础操作层

4. 新增 `InteractionManager`
   - 射线拾取是后续选择、高亮、标注、编辑的入口

5. 新增 `MaterialManager`、`TextureManager`、`EnvironmentManager`
   - 这会决定后续 PBR、HDR、后处理和 WebGPU 材质迁移成本

6. 新增 `RenderBackendManager`
   - 即使第一版只接 WebGL，也建议接口先设计出来

7. 预留 `TSLManager`
   - 暂时可以不实现，但命名和边界先占住

## 9. 建议目录结构

```text
packages/core/src/
  core/
  engine/
  scene/
  render/
  camera/
  controls/
  assets/
  materials/
  textures/
  interaction/
  animation/
  effects/
  helpers/
  diagnostics/
  math/
  webgpu/
  xr/
  physics/
  utils/
  types/
  presets/
```

## 10. 封装原则

- 以能力域封装，不以单个 Three.js 类机械封装
- 所有模块都应支持 `init/update/dispose`
- 异步资源能力统一支持 `progress/success/error/cancel`
- 业务高频动作优先封装：加载、切视角、拾取、高亮、聚焦、切后端
- 保留原始 Three.js 对象出口，避免 SDK 过度封死
- WebGPU 相关能力必须从第一天起和 WebGL 分层隔离
- 材质与后处理设计时，避免把 WebGL 私有实现写进公共接口
