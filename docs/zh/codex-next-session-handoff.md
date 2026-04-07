# Codex 下次续接记录

更新时间：2026-04-07

## 今天完成的内容

### 1. `CerebroEngine` 对外入口继续收敛

当前 `packages/core` 已明确转向 facade-only 入口，不再保留原有顶层平铺方法兼容层。

当前稳定子门面包括：

- `engine.assets`
  - `loadLocalModel(file)`
  - `loadModelFromURL(url, extension?)`
  - `clear()`
- `engine.helpers`
  - `setGridVisible(visible)`
  - `setAxesVisible(visible)`
- `engine.capabilities`
  - `state`
  - `hasFeature(feature)`
- `engine.scene`
  - `summary`
  - `findByName(name)`
  - `getBoundsByName(name)`
- `engine.render`
  - `canvas`
  - `viewport`
  - `resize()`
- `engine.events`
  - `on(event, handler)`
  - `off(event, handler)`
- `engine.camera`
  - `state`
- `engine.selection`
  - `current`
  - `clear()`
- `engine.gizmo`
  - `state`
  - `setEnabled(enabled)`
  - `setMode(mode)`
  - `setSpace(space)`
  - `attachByName(name)`
  - `attachSelection()`
  - `detach()`
- `engine.environment`
  - `state`
  - `setBackgroundColor(color)`
  - `setBackgroundMapFromURL(url)`
  - `clearBackground()`
  - `setEnvironmentMapFromURL(url)`
  - `clearEnvironment()`
- `engine.materials`
  - `state`
  - `applyColorByName(name, color)`
  - `applyColorToSelection(color)`
  - `setWireframeByName(name, enabled)`
  - `setWireframeOnSelection(enabled)`
  - `clearByName(name)`
  - `clearSelection()`
  - `clearAll()`
- `engine.highlight`
  - `state`
  - `setHoverEnabled(enabled)`
  - `setSelectionEnabled(enabled)`
  - `setHoverColor(color)`
  - `setSelectionColor(color)`
  - `clear()`
- `engine.textures`
  - `state`
  - `applyColorMapByName(name, url)`
  - `applyColorMapToSelection(url)`
  - `clearByName(name)`
  - `clearSelection()`
  - `clearAll()`
- `engine.transform`
  - `setPositionByName(name, position)`
  - `setPositionOnSelection(position)`
  - `setRotationByName(name, rotation)`
  - `setRotationOnSelection(rotation)`
  - `setScaleByName(name, scale)`
  - `setScaleOnSelection(scale)`
  - `setByName(name, transform)`
  - `setOnSelection(transform)`
  - `lookAtByName(name, target)`
  - `lookAtSelection(target)`
  - `resetByName(name)`
  - `resetSelection()`
- `engine.shadow`
  - `state`
  - `setEnabled(enabled)`
  - `setQuality(quality)`
  - `setBias(bias)`
  - `setNormalBias(normalBias)`
  - `setCoverage(coverage)`
  - `setMaxDistance(maxDistance)`
  - `setCastByName(name, enabled)`
  - `setCastOnSelection(enabled)`
  - `setReceiveByName(name, enabled)`
  - `setReceiveOnSelection(enabled)`
  - `clearByName(name)`
  - `clearSelection()`
  - `clearAll()`
- `engine.postprocessing`
  - `state`
  - `setEnabled(enabled)`
  - `setOutlineEnabled(enabled)`
  - `setBloomEnabled(enabled)`
  - `setFxaaEnabled(enabled)`
  - `setBloomStrength(strength)`
  - `setBloomRadius(radius)`
  - `setBloomThreshold(threshold)`
- `engine.time`
  - `state`
  - `setTimeScale(scale)`
  - `pause()`
  - `resume()`
  - `reset()`
- `engine.animation`
  - `state`
  - `listClipsByName(name)`
  - `listSelectionClips()`
  - `playClipByName(name, clipName?)`
  - `playSelectionClip(clipName?)`
  - `pauseByName(name)`
  - `pauseSelection()`
  - `pauseAll()`
  - `resumeByName(name)`
  - `resumeSelection()`
  - `resumeAll()`
  - `stopByName(name)`
  - `stopSelection()`
  - `stopAll()`
- `engine.diagnostics`
  - `getSnapshot()`

### 2. `engine.scene` 完成第一版只读 facade 建模

- 新增 `engine.scene.summary`，当前提供：
  - `rootChildren`
  - `totalObjects`
  - `loadedModelCount`
  - `loadedModelNames`
- 新增 `engine.scene.findByName(name)`。
- 新增 `engine.scene.getBoundsByName(name)`。
- 保持只读 / 最小查询原则，不直接暴露 Three.js 根场景实例。

### 3. `engine.diagnostics` 增补场景摘要

- `engine.diagnostics.getSnapshot()` 当前除原有能力、资源、环境、运行态信息外，新增：
  - `scene.rootChildren`
  - `scene.totalObjects`
  - `scene.loadedModelCount`
  - `scene.loadedModelNames`
- `EngineKernel` 已在初始化完成、模型加载、模型清理和销毁兜底阶段同步该摘要，保持诊断快照与当前场景结构对齐。

### 4. playground 持续 dogfood 新门面

`apps/playground` 已切到只使用稳定 facade：

- `engine.assets.loadLocalModel(...)`
- `engine.helpers.setGridVisible(...)`
- `engine.helpers.setAxesVisible(...)`
- `engine.capabilities.state`
- `engine.scene.summary`
- `engine.render.resize()`
- `engine.events.on(...)`
- `engine.camera.state`
- `engine.diagnostics.getSnapshot()`

### 5. `InteractionManager` 最小交互骨架已接入

- 已新增：
  - `src/interaction/InteractionManager.ts`
  - `src/interaction/types.ts`
- 当前通过事件系统提供最小交互结果：
  - `objectHovered`
  - `objectClicked`
  - `objectDoubleClicked`
- 交互结果当前以稳定快照结构对外传递，不直接暴露 Three.js 对象实例：
  - `objectId`
  - `name`
  - `type`
  - `point`
  - `distance`
  - `clientX / clientY`
- 当前已补：
  - `pointerleave` 时 hover 自动清空
  - helper / light 子树过滤
  - 命中子 mesh 时向上归一到更稳定的交互目标
- `apps/playground` 已开始用 `objectClicked` 做第一轮 dogfood，点击模型后会更新交互状态显示。

### 6. `SelectionManager` 最小选择闭环已接入

- 已新增：
  - `src/interaction/SelectionManager.ts`
- 当前通过：
  - `selectionChanged` 事件
  - `engine.selection.current`
  - `engine.selection.clear()`
- 当前选择状态直接承接点击命中的稳定快照结构，先完成最小可读 / 可清空闭环。
- 当前已补选择去重，重复点击同一对象或重复 miss 不会重复派发 `selectionChanged`。
- `apps/playground` 已开始用 `selectionChanged` 做第二轮 dogfood，显示当前选中对象。

### 7. `EnvironmentManager` 最小环境闭环已接入

- 已新增：
  - `src/environment/EnvironmentManager.ts`
  - `src/environment/types.ts`
- 当前通过：
  - `engine.environment.state`
  - `engine.environment.setBackgroundColor(color)`
  - `engine.environment.clearBackground()`
- 第一阶段先把背景色从 `SceneManager` 中收敛到独立环境层，后续再扩到 HDRI、environment map 与 PMREM。
- `apps/playground` 已开始用环境开关做 dogfood，支持在深浅背景间切换。

### 7.1 `EnvironmentManager` 已推进到增强版最小闭环

- 当前环境层不再只停留在背景色，已经补上：
  - `engine.environment.setBackgroundMapFromURL(url)`
  - `engine.environment.setEnvironmentMapFromURL(url)`
  - `engine.environment.clearEnvironment()`
- 当前已实现：
  - `background / environment` 分离
  - 常规等距全景图与 `.hdr` URL 接入
  - PMREM 预过滤
  - 环境资源缓存复用
- `apps/playground` 已开始用环境层增强接口做 dogfood，可分别应用背景全景图和环境贴图。

### 8. `packages/core` 建立第一批单测底座

- 已在 `packages/core/package.json` 中接入 `vitest`，新增：
  - `pnpm --filter @cerebro3d/core run test`
  - `pnpm --filter @cerebro3d/core run test:watch`
- 当前单测已统一迁移到 `packages/core/tests/`，不再散落在 `src/` 目录中。
- 已补首批测试文件：
  - `tests/diagnostics-manager.test.ts`
  - `tests/cerebro-error.test.ts`
  - `tests/cerebro-engine.test.ts`
  - `tests/engine-kernel.test.ts`
  - `tests/event-bus.test.ts`
  - `tests/model-loader-manager.test.ts`
  - `tests/interaction-manager.test.ts`
  - `tests/selection-manager.test.ts`
  - `tests/environment-manager.test.ts`

### 9. `MaterialManager` 最小材质闭环已接入

- 已新增：
  - `src/materials/MaterialManager.ts`
  - `src/materials/types.ts`
- 当前通过稳定 facade 提供最小材质覆盖能力：
  - `engine.materials.state`
  - `engine.materials.applyColorByName(name, color)`
  - `engine.materials.applyColorToSelection(color)`
  - `engine.materials.setWireframeByName(name, enabled)`
  - `engine.materials.setWireframeOnSelection(enabled)`
  - `engine.materials.clearByName(name)`
  - `engine.materials.clearSelection()`
  - `engine.materials.clearAll()`
- 第一阶段只承接颜色覆盖、线框覆盖和原始材质恢复，不直接暴露 Three.js 材质实例。
- 当前实现会为覆盖目标克隆材质并保留原始材质引用，清理覆盖或清空模型时会恢复并释放临时材质，避免直接污染原始材质实例。
- 当前材质层已升级为“分作用域覆盖模型”，至少区分：
  - `manual`
  - `highlight:hover`
  - `highlight:selection`
- 这样手动材质覆盖与 hover / selection 高亮可以叠加存在，清掉高亮后会自然恢复到手动覆盖状态，而不会把业务主动设置的材质一起抹掉。
- `apps/playground` 已开始用 `materials` facade 做 dogfood，可对当前选中对象做高亮、线框切换和覆盖清理。
- 已补材质层测试：
  - `tests/material-manager.test.ts`

### 10. `HighlightManager` 最小高亮闭环已接入

- 已新增：
  - `src/highlight/HighlightManager.ts`
  - `src/highlight/types.ts`
- 当前通过稳定 facade 提供最小高亮控制能力：
  - `engine.highlight.state`
  - `engine.highlight.setHoverEnabled(enabled)`
  - `engine.highlight.setSelectionEnabled(enabled)`
  - `engine.highlight.setHoverColor(color)`
  - `engine.highlight.setSelectionColor(color)`
  - `engine.highlight.clear()`
- 当前高亮层监听：
  - `objectHovered`
  - `selectionChanged`
- hover 与 selection 高亮分别走独立材质作用域，不直接暴露或污染 Three.js 材质实例。
- `apps/playground` 已开始用 `highlight` facade 做 dogfood，可切换 hover / selection 高亮开关。
- 已补高亮层测试：
  - `tests/highlight-manager.test.ts`

### 11. `TextureManager` 最小纹理闭环已接入

- 已新增：
  - `src/textures/TextureManager.ts`
  - `src/textures/types.ts`
- 当前通过稳定 facade 提供最小纹理能力：
  - `engine.textures.state`
  - `engine.textures.applyColorMapByName(name, url)`
  - `engine.textures.applyColorMapToSelection(url)`
  - `engine.textures.clearByName(name)`
  - `engine.textures.clearSelection()`
  - `engine.textures.clearAll()`
- 当前纹理层负责：
  - URL -> Texture 的最小缓存
  - 颜色贴图加载失败的标准错误归一
  - 将纹理应用到材质层的独立 `texture:manual` 作用域
- 当前纹理层与材质/高亮层不再互相覆盖：
  - 手动颜色/线框覆盖保留在 `manual`
  - 手动纹理覆盖走 `texture:manual`
  - hover / selection 高亮继续走各自高亮作用域
- 这样清理纹理覆盖时不会抹掉手动颜色覆盖，清理高亮时也不会抹掉纹理覆盖。
- `apps/playground` 已开始用 `textures` facade 做 dogfood，可对当前选中对象应用示例纹理并清理。
- 已补纹理层测试：
  - `tests/texture-manager.test.ts`

### 12. `AssetCacheManager` 最小缓存骨架已接入

- 已新增：
  - `src/assets/AssetCacheManager.ts`
- 当前提供统一的内部缓存语义：
  - `acquire(kind, url, loader, disposer)`
  - `release(kind, url)`
  - `getState()`
  - `clear()`
  - `dispose()`
- 当前缓存层已具备：
  - URL 级缓存
  - 引用计数雏形
  - 相同 URL 资源加载结果复用
- 当前已正式接入：
  - `TextureManager`
  - `ModelLoaderManager` 的远程 URL 加载路径
- 纹理层与远程模型路径都不再自带独立 Map 缓存，而是统一走 `AssetCacheManager`。
- 当前已验证：
  - 相同 URL 纹理只加载一次
  - 多对象共享同一纹理时引用计数递增
  - 最后一个引用释放后才真正释放缓存资源
- 当前远程模型 URL 路径已具备：
  - 相同 URL 源模型只真正加载一次
  - 每次请求返回独立 clone 实例，避免同一 Three.js 对象重复挂到场景
  - `clearModels()` 与 `dispose()` 时会释放模型缓存引用
- 这一轮同时补齐了引擎销毁阶段对已加载模型的资源释放，不再只在 `clearModels()` 时深度释放模型资源。
- 已补缓存层测试：
  - `tests/asset-cache-manager.test.ts`
- 已补模型缓存测试：
  - `tests/model-loader-manager.test.ts`
  - `tests/engine-kernel.test.ts`

### 13. `TransformManager` 已正式接入稳定 facade 与主链路

- 已有文件：
  - `src/scene/TransformManager.ts`
- 当前不再只是“文件存在”，而是已经正式接入：
  - `EngineModules`
  - `EngineKernel`
  - `CerebroEngine` 稳定 facade
- 当前通过稳定 facade 提供最小变换控制能力：
  - `engine.transform.setPositionByName(name, position)`
  - `engine.transform.setPositionOnSelection(position)`
  - `engine.transform.setRotationByName(name, rotation)`
  - `engine.transform.setRotationOnSelection(rotation)`
  - `engine.transform.setScaleByName(name, scale)`
  - `engine.transform.setScaleOnSelection(scale)`
  - `engine.transform.setByName(name, transform)`
  - `engine.transform.setOnSelection(transform)`
  - `engine.transform.lookAtByName(name, target)`
  - `engine.transform.lookAtSelection(target)`
  - `engine.transform.resetByName(name)`
  - `engine.transform.resetSelection()`
- 当前实现仍坚持 facade-only 语义，不直接向业务侧暴露 Three.js 对象实例。
- `apps/playground` 已开始用 `transform` facade 做 dogfood，可对当前选中对象做抬起、放大和重置。
- 已补变换层测试：
  - `tests/transform-manager.test.ts`
  - `tests/cerebro-engine.test.ts`
  - `tests/engine-kernel.test.ts`
- 当前已覆盖：
  - 诊断快照中的场景摘要与防御性拷贝
  - 诊断事件 / 错误缓冲区裁剪
  - 标准错误归一与重建
  - facade 桥接行为与“旧平铺方法不再暴露”约束
  - `invalid-state / repeated-dispose / init-failure` 高风险边界
  - `modelLoadError / trackResourceLoadFailure / listenerFailed` 诊断链路
  - `container-not-found / event off / event clear` 基础约束
  - `interaction hover / click / dblclick / dispose-clear` 交互事件链路
  - `selection current / selectionChanged / clear` 选择状态链路
  - `pointerleave / helper-filter / stable-target / selection-dedup` 交互细节约束
  - `environment init / setBackgroundColor / clearBackground` 环境状态链路

### 14. `TimeManager` + `AnimationManager` 第一条阶段 C 闭环已接入

- 已新增：
  - `src/time/TimeManager.ts`
  - `src/time/types.ts`
  - `src/animation/AnimationManager.ts`
  - `src/animation/types.ts`
- 当前通过稳定 facade 提供最小时间与动画能力：
  - `engine.time.state`
  - `engine.time.setTimeScale(scale)`
  - `engine.time.pause()`
  - `engine.time.resume()`
  - `engine.time.reset()`
  - `engine.animation.state`
  - `engine.animation.listClipsByName(name)`
  - `engine.animation.listSelectionClips()`
  - `engine.animation.playClipByName(name, clipName?)`
  - `engine.animation.playSelectionClip(clipName?)`
  - `engine.animation.pauseByName(name)`
  - `engine.animation.pauseSelection()`
  - `engine.animation.pauseAll()`
  - `engine.animation.resumeByName(name)`
  - `engine.animation.resumeSelection()`
  - `engine.animation.resumeAll()`
  - `engine.animation.stopByName(name)`
  - `engine.animation.stopSelection()`
  - `engine.animation.stopAll()`
- 当前已补：
  - `frameTick` 时间帧事件
  - 渲染循环统一时间推进
  - 模型动画 clip 注册与查询
  - 当前选中对象动画播放 / 暂停 / 恢复 / 停止
  - GLTF / FBX 动画片段在模型加载链路中的保留
- `apps/playground` 已开始用 `time` / `animation` facade 做 dogfood，可暂停时间并播放当前选中对象的首个动画。
- 已补测试：
  - `tests/time-manager.test.ts`
  - `tests/animation-manager.test.ts`
  - `tests/cerebro-engine.test.ts`
  - `tests/engine-kernel.test.ts`

### 14.1 动画语义已继续增强到“随机过渡”场景

- 当前 `engine.animation` 在已有显式过渡、上下一个 clip 过渡基础上，新增：
  - `transitionToRandomClipByName(name, options)`
  - `transitionToRandomSelectionClip(options)`
- 当前语义约束为：
  - 仅通过稳定 facade 对外暴露，不新增旧顶层平铺入口
  - 按名称对象与当前选中对象两条链路都已具备随机过渡能力
  - 当当前选中对象存在多段 clip 时，随机过渡会优先避开当前活动 clip
  - 当前已提供更稳定的 `mode` 策略：
    - `avoid-current`
    - `allow-current`
  - `allowCurrentClip` 仍可作为兼容别名继续工作
  - 下次可继续补一档更业务化的随机策略，例如：
    - 仅在非 `paused` / 非 `active` clip 中随机
  - 若只有一段 clip，则允许回落到该唯一 clip
- `apps/playground` 已补随机过渡按钮，并在动画遥测中显示：
  - 当前 clip 时间进度
  - 过渡剩余时间
  - 随机过渡策略选择器
  - UI 面板纵向滚动
- 已补测试：
  - `tests/cerebro-engine.test.ts`
  - `tests/engine-kernel.test.ts`

### 16. `ShadowManager` 第一条阶段 C 阴影视觉闭环已接入

- 已新增：
  - `src/shadow/ShadowManager.ts`
  - `src/shadow/types.ts`
- 当前通过稳定 facade 提供最小阴影能力：
  - `engine.shadow.state`
  - `engine.shadow.setEnabled(enabled)`
  - `engine.shadow.setQuality(quality)`
  - `engine.shadow.setBias(bias)`
  - `engine.shadow.setNormalBias(normalBias)`
  - `engine.shadow.setCoverage(coverage)`
  - `engine.shadow.setMaxDistance(maxDistance)`
  - `engine.shadow.setCastByName(name, enabled)`
  - `engine.shadow.setCastOnSelection(enabled)`
  - `engine.shadow.setReceiveByName(name, enabled)`
  - `engine.shadow.setReceiveOnSelection(enabled)`
  - `engine.shadow.clearByName(name)`
  - `engine.shadow.clearSelection()`
  - `engine.shadow.clearAll()`
- 当前已补：
  - 全局阴影开关
  - `low / medium / high` 质量预设
  - 当前选中对象与按名称对象的 cast / receive 控制
  - 默认主方向光阴影相机范围同步
  - `bias / normalBias / coverage / maxDistance` 高级阴影调参
- `apps/playground` 已开始用 `shadow` facade 做 dogfood，可开启阴影、切换质量、调整高级阴影参数，并控制当前选中对象的投射 / 接收阴影。
- 已补测试：
  - `tests/shadow-manager.test.ts`
  - `tests/cerebro-engine.test.ts`
  - `tests/engine-kernel.test.ts`

### 17. `PostProcessingManager` 第一条阶段 C 后处理闭环已接入

- 已新增：
  - `src/postprocessing/PostProcessingManager.ts`
  - `src/postprocessing/types.ts`
- 当前通过稳定 facade 提供最小后处理能力：
  - `engine.postprocessing.state`
  - `engine.postprocessing.setEnabled(enabled)`
  - `engine.postprocessing.setOutlineEnabled(enabled)`
  - `engine.postprocessing.setBloomEnabled(enabled)`
  - `engine.postprocessing.setFxaaEnabled(enabled)`
  - `engine.postprocessing.setBloomStrength(strength)`
  - `engine.postprocessing.setBloomRadius(radius)`
  - `engine.postprocessing.setBloomThreshold(threshold)`
- 当前已补：
  - `EffectComposer` 骨架
  - `RenderPass`
  - `OutlinePass`
  - `UnrealBloomPass`
  - `FXAAPass`
  - 与 `HighlightManager` 的 hover / selection outline 联动
  - 渲染循环切到后处理管线统一出帧
- `apps/playground` 已开始用 `postprocessing` facade 做 dogfood，可启用后处理、Bloom、FXAA 并调整 Bloom 参数。
- 已补测试：
  - `tests/post-processing-manager.test.ts`
  - `tests/cerebro-engine.test.ts`
  - `tests/engine-kernel.test.ts`

### 18. `GizmoManager` 第一条阶段 C 编辑增强闭环已接入

- 已新增：
  - `src/gizmo/GizmoManager.ts`
  - `src/gizmo/types.ts`
- 当前通过稳定 facade 提供最小 gizmo 能力：
  - `engine.gizmo.state`
  - `engine.gizmo.setEnabled(enabled)`
  - `engine.gizmo.setMode(mode)`
  - `engine.gizmo.setSpace(space)`
  - `engine.gizmo.attachByName(name)`
  - `engine.gizmo.attachSelection()`
  - `engine.gizmo.detach()`
- 当前已补：
  - `TransformControls` 接入
  - 与 `SelectionManager` 的自动 attach / detach 联动
  - `translate / rotate / scale` 模式切换
  - `world / local` 空间切换
  - gizmo 拖拽期间与 `OrbitControls` 的互斥处理
- `apps/playground` 已开始用 `gizmo` facade 做 dogfood，可启用 gizmo、切换 mode / space，并对当前选中对象 attach / detach。
- 已补测试：
  - `tests/gizmo-manager.test.ts`
  - `tests/cerebro-engine.test.ts`
  - `tests/engine-kernel.test.ts`

## 当前状态判断

当前 `packages/core` 已经从“单一平铺门面”收敛到“稳定子门面主入口”阶段。

这意味着：

- 外部接入必须统一走稳定 facade
- 内部 manager 仍未直接暴露给业务侧
- `scene / capabilities / diagnostics` 第一轮 facade 建模已经具备最小可用闭环
- `interaction` 已进入最小骨架阶段，并先通过事件系统对外承接交互结果
- `selection` 已进入最小闭环阶段，并通过 facade + event 双通道对外暴露
- `environment` 已进入增强版最小闭环阶段，并通过 facade 对外承接背景与环境层入口
- `materials` 已进入最小闭环阶段，并通过 facade 对外承接颜色/线框覆盖语义
- `highlight` 已进入最小闭环阶段，并通过 facade 对外承接 hover / selection 高亮语义
- `textures` 已进入最小闭环阶段，并通过 facade 对外承接基础颜色贴图语义
- `asset cache` 已进入最小内部骨架阶段，并开始统一承接 URL 资源缓存语义
- `transform` 已进入最小闭环阶段，并通过 facade 对外承接对象变换语义
- `shadow` 已进入增强版最小闭环阶段，并通过 facade 对外承接阴影语义与高级调参能力
- `postprocessing` 已进入最小闭环阶段，并通过 facade 对外承接基础后处理语义
- `time` 已进入最小闭环阶段，并通过 facade 对外承接统一时间推进语义
- `animation` 已进入最小闭环阶段，并通过 facade 对外承接模型 clip 播放语义
- `gizmo` 已进入最小闭环阶段，并通过 facade 对外承接编辑型对象操控语义
- 后续应继续按任务规划和标准文档推进，而不是回退兼容层设计

从阶段 A 口径看，`ConfigManager`、类型化事件、相机/控制拆分、渲染拆分、`Object/Transform/Bounds` 基础层现在已经都具备真实落地形态，阶段 A 可以视为实质完成。

## 下次建议从这里开始

### 推荐起点：按任务规划继续进入标准开发节奏

当前这一轮 facade 收口目标已基本完成，下次优先做这几件事：

1. 在 [packages/core/src/core/CerebroEngine.ts](../../packages/core/src/core/CerebroEngine.ts) 继续保持 facade-only 入口，不新增任何顶层平铺快捷方法。
2. 阶段 A 已实质收口，阶段 B 已形成多条最小闭环，阶段 C 现已完成 `time / animation / shadow / postprocessing / gizmo` 五条闭环，其中阴影已补到增强版最小闭环，下一步可以继续推进更丰富的动画 / 阴影策略 / 后处理组合语义。
   - 若继续沿动画线推进，优先补“更业务化的随机过渡策略”，例如仅在非 `paused` / 非 `active` clip 中随机。
3. 同步 README / 示例 / 文档中的使用方式，统一只写稳定子门面和事件接入方式。
4. 若以上完成，再按 [cerebro3d-task-plan.md](./cerebro3d-task-plan.md) 继续推进阴影、后处理或更丰富的材质 / 纹理 / 动画语义。

## 本轮验证情况

- 已完成代码层收口、`scene` / `diagnostics` 扩展与 playground 接入调整。
- `packages/core` 首批单测已接入并通过。
- 第二批高风险边界测试已补齐并通过。
- 资源加载失败与事件监听失败诊断链路测试已补齐并通过。
- 容器不存在与事件取消订阅 / 清空测试已补齐并通过。
- `InteractionManager` 最小交互骨架与 dogfood 已完成，交互层测试已通过。
- `SelectionManager` 最小选择闭环与 dogfood 已完成，选择层测试已通过。
- hover/miss 语义、helper 过滤和选择去重已补齐并通过。
- `EnvironmentManager` 增强版最小环境闭环与 dogfood 已完成，环境层测试已通过。
- `MaterialManager` 最小材质闭环与 dogfood 已完成，材质层测试已通过。
- `HighlightManager` 最小高亮闭环与 dogfood 已完成，高亮层测试已通过。
- `TextureManager` 最小纹理闭环与 dogfood 已完成，纹理层测试已通过。
- `AssetCacheManager` 最小缓存骨架已完成，缓存层测试已通过，并已接入纹理路径与远程模型 URL 路径。
- 引擎销毁阶段对已加载模型的深度释放已补齐，相关缓存引用释放已通过测试。
- `TransformManager` 已正式接入稳定 facade，变换层 dogfood 与测试已通过。
- `TimeManager` + `AnimationManager` 第一条阶段 C 闭环已完成，时间/动画层 dogfood 与测试已通过。
- 动画随机过渡语义已扩展到 by-name 与 selection 两条链路，并升级为 `mode` 策略选项；playground 也已补纵向滚动，新增 facade / kernel / 测试均已通过。
- `ShadowManager` 第一条阶段 C 阴影视觉闭环已完成，阴影层 dogfood 与测试已通过。
- `ShadowManager` 高级阴影调参已完成，新增 facade、测试与 playground 参数面板均已通过验证。
- `PostProcessingManager` 第一条阶段 C 后处理闭环已完成，后处理层 dogfood 与测试已通过。
- `GizmoManager` 第一条阶段 C 编辑增强闭环已完成，gizmo 层 dogfood 与测试已通过。
- `packages/core` 单测已统一收口到 `tests/` 目录，测试与源码职责边界更清晰。
- `apps/playground/src/App.vue` 已修复上一轮遗留的乱码文本，并保持阴影控制面板可正常构建。
- 本地类型检查、单测和 playground 构建均已通过。
