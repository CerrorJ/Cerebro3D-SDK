# Codex 下次续接记录

更新时间：2026-04-11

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
  - `setBackgroundIntensity(intensity)`
  - `setBackgroundRotationDegrees(rotationDegrees)`
  - `clearBackground()`
  - `setEnvironmentMapFromURL(url)`
  - `setEnvironmentIntensity(intensity)`
  - `setEnvironmentRotationDegrees(rotationDegrees)`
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
  - `applyNormalMapByName(name, url)`
  - `applyNormalMapToSelection(url)`
  - `applyRoughnessMapByName(name, url)`
  - `applyRoughnessMapToSelection(url)`
  - `applyMetalnessMapByName(name, url)`
  - `applyMetalnessMapToSelection(url)`
  - `clearChannelByName(name, channel)`
  - `clearSelectionChannel(channel)`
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
  - `applyPreset(preset)`
  - `applyQualityProfile(profile)`
  - `applyViewMode(mode)`
  - `setPassOrder(passOrder)`
  - `applyBloomStyle(style)`
  - `applyOutlineStyle(style)`
  - `applyVisualStyle(style)`
  - `applyAntiAliasingStyle(style)`
  - `applyOutputStyle(style)`
  - `setResolutionStrategy(strategy)`
  - `setResolutionScale(scale)`
  - `setToneMapping(toneMapping)`
  - `setToneMappingExposure(exposure)`
  - `setOutputColorSpace(outputColorSpace)`
  - `setOutlineScope(scope)`
  - `restoreBaseSemantic()`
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
  - `playSequenceByName(name, clipNames, options?)`
  - `playSelectionClip(clipName?)`
  - `playSelectionSequence(clipNames, options?)`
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
  - `engine.environment.setBackgroundIntensity(intensity)`
  - `engine.environment.setBackgroundRotationDegrees(rotationDegrees)`
  - `engine.environment.setEnvironmentMapFromURL(url)`
  - `engine.environment.setEnvironmentIntensity(intensity)`
  - `engine.environment.setEnvironmentRotationDegrees(rotationDegrees)`
  - `engine.environment.clearEnvironment()`
- 当前已实现：
  - `background / environment` 分离
  - 常规等距全景图与 `.hdr` URL 接入
  - 背景 / 环境强度调节
  - 背景 / 环境水平旋转语义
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

### 11. `TextureManager` 增强版最小纹理闭环已接入

- 已新增：
  - `src/textures/TextureManager.ts`
  - `src/textures/types.ts`
- 当前通过稳定 facade 提供最小纹理能力：
  - `engine.textures.state`
  - `engine.textures.applyColorMapByName(name, url)`
  - `engine.textures.applyColorMapToSelection(url)`
  - `engine.textures.applyNormalMapByName(name, url)`
  - `engine.textures.applyNormalMapToSelection(url)`
  - `engine.textures.applyRoughnessMapByName(name, url)`
  - `engine.textures.applyRoughnessMapToSelection(url)`
  - `engine.textures.applyMetalnessMapByName(name, url)`
  - `engine.textures.applyMetalnessMapToSelection(url)`
  - `engine.textures.clearChannelByName(name, channel)`
  - `engine.textures.clearSelectionChannel(channel)`
  - `engine.textures.clearByName(name)`
  - `engine.textures.clearSelection()`
  - `engine.textures.clearAll()`
- 当前纹理层负责：
  - URL -> Texture 的最小缓存
  - 颜色贴图加载失败的标准错误归一
  - 将纹理应用到材质层的独立 `texture:manual` 作用域
- 当前已补：
  - 颜色 / 法线 / 粗糙度 / 金属度四个稳定贴图通道
  - 单通道清理而不影响同对象其他贴图通道
  - 相同 URL 在不同贴图通道间按通道隔离缓存，避免颜色空间互相污染
  - 纹理状态快照已升级为多通道字段：
    - `colorMapUrl`
    - `normalMapUrl`
    - `roughnessMapUrl`
    - `metalnessMapUrl`
- 当前纹理层与材质/高亮层不再互相覆盖：
  - 手动颜色/线框覆盖保留在 `manual`
  - 手动纹理覆盖走 `texture:manual`
  - hover / selection 高亮继续走各自高亮作用域
- 这样清理纹理覆盖时不会抹掉手动颜色覆盖，清理高亮时也不会抹掉纹理覆盖。
- `apps/playground` 已开始用 `textures` facade 做 dogfood，可对当前选中对象分别应用颜色 / 法线 / 粗糙度 / 金属度示例贴图，并按通道清理。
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
  - 失败资源记录与重试后清理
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
    - `idle-only`
  - `allowCurrentClip` 仍可作为兼容别名继续工作
  - 当前 `idle-only` 已可优先只在非 `paused` / 非 `active` clip 中随机
  - 若只有一段 clip，则允许回落到该唯一 clip
- `apps/playground` 已补随机过渡按钮，并在动画遥测中显示：
  - 当前 clip 时间进度
  - 过渡剩余时间
  - 随机过渡策略选择器
  - UI 面板纵向滚动
- 已补测试：
  - `tests/cerebro-engine.test.ts`
  - `tests/engine-kernel.test.ts`

### 14.2 动画语义已继续增强到“序列编排”场景

- 当前 `engine.animation` 在已有单 clip、显式过渡与随机过渡基础上，新增：
  - `playSequenceByName(name, clipNames, options?)`
  - `playSelectionSequence(clipNames, options?)`
- 当前序列编排语义约束为：
  - 仅通过稳定 facade 对外暴露，不新增旧顶层平铺入口
  - 支持按给定 clip 列表顺序自动串播
  - 支持两种稳定模式：
    - `once`
    - `repeat-sequence`
  - 序列内部每段 clip 按 `once` 语义播放，最终一段可通过 `clampWhenFinished` 控制末帧保持
  - 当前已支持 `iterationCount`：
    - `once` 模式默认 1 轮
    - `repeat-sequence` 模式默认无限轮
    - 可显式指定有限轮数后自动结束
  - `animation.state` 已新增：
    - `sequenceCount`
    - `activeSequences`
  - `activeSequences` 当前进一步暴露：
    - `sequenceIteration`
    - `iterationCount`
  - 业务侧可在不监听底层 `AnimationMixer` 的前提下读取当前活动编排状态
- `apps/playground` 已补序列模式选择与“按当前列表播放动画序列”按钮，可直接用当前选中对象的 clip 列表做 dogfood。
- 已补测试：
  - `tests/animation-manager.test.ts`
  - `tests/cerebro-engine.test.ts`
  - `tests/engine-kernel.test.ts`

### 14.3 动画语义已继续增强到“序列事件”场景

- 当前 `engine.events` 在已有动画开始 / 暂停 / 恢复 / 停止 / 完成与过渡事件基础上，新增稳定序列生命周期事件：
  - `animationSequenceStarted`
  - `animationSequenceStepChanged`
  - `animationSequenceCompleted`
- 当前事件语义约束为：
  - 统一通过类型化事件总线对外暴露，不新增低层回调或 `AnimationMixer` 暴露
  - `animationSequenceStarted` 仅表示一条序列编排的启动
  - `animationSequenceStepChanged` 用于序列步进，包括 `repeat-sequence` 回到首段时的新一轮步进
  - `animationSequenceCompleted` 表示一整轮序列已播放完成；在 `repeat-sequence` 模式下，每完成一轮都会派发一次
  - 事件载荷当前提供：
    - `clipNames`
    - `currentStepIndex`
    - `currentClipName`
    - `mode`
    - `clampWhenFinished`
    - `sequenceIteration`
    - `iterationCount`
- `apps/playground` 已补序列事件 dogfood，当前会在状态栏直接展示序列启动、步进与完成信息。
- 已补测试：
  - `tests/animation-manager.test.ts`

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
  - `engine.postprocessing.applyPreset(preset)`
  - `engine.postprocessing.applyQualityProfile(profile)`
  - `engine.postprocessing.applyViewMode(mode)`
  - `engine.postprocessing.setPassOrder(passOrder)`
  - `engine.postprocessing.applyBloomStyle(style)`
  - `engine.postprocessing.applyOutlineStyle(style)`
  - `engine.postprocessing.setOutlineScope(scope)`
  - `engine.postprocessing.restoreBaseSemantic()`
  - `engine.postprocessing.applyVisualStyle(style)`
  - `engine.postprocessing.applyAntiAliasingStyle(style)`
  - `engine.postprocessing.applyOutputStyle(style)`
  - `engine.postprocessing.setResolutionStrategy(strategy)`
  - `engine.postprocessing.setResolutionScale(scale)`
  - `engine.postprocessing.setToneMapping(toneMapping)`
  - `engine.postprocessing.setToneMappingExposure(exposure)`
  - `engine.postprocessing.setOutputColorSpace(outputColorSpace)`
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
  - `performance / clarity / cinematic` 稳定组合预设
  - `performance / balanced / quality` 稳定性能质量档位
  - `outline-before-bloom / bloom-before-outline` 稳定 pass 排序语义
  - `subtle / balanced / dramatic` 稳定 Bloom 风格语义
  - `soft / balanced / bold` 稳定 Outline 风格语义
  - `neutral / vivid / filmic` 稳定输出风格语义
  - `technical / balanced / cinematic` 稳定视觉组合风格语义
  - `browse / inspect / present` 面向业务状态切换的稳定视图模式语义
  - `disabled / balanced / refined` 稳定抗锯齿风格语义
  - `manual / auto-performance / auto-balanced / auto-quality` 稳定分辨率策略
  - `resolution scale` 手动精调与 `effective resolution scale` 自动收敛
  - 手动开关与 Bloom 参数调整后自动回落为 `custom` 语义
  - `tone mapping / exposure / output color space` 稳定输出控制
  - `outlineScope` 稳定作用域语义：
    - `all`
    - `hover-only`
    - `selection-only`
  - `semanticBase / overrideKeys` 基础语义追踪，可稳定识别基础来源与叠加覆盖
  - `restoreBaseSemantic()` 恢复基础语义并清空叠加覆盖
- `apps/playground` 已开始用 `postprocessing` facade 做 dogfood，可启用后处理、应用预设、切换质量档位、pass 排序、Bloom/Outline/输出/视觉/抗锯齿风格与分辨率策略，并调整 Bloom、resolution scale、tone mapping、输出色彩空间与曝光参数。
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

当前 `packages/core` 已经从“阶段 A 基础架构收敛 + 阶段 B / C 最小闭环”推进到“阶段 D 双后端最小闭环已进入进行中状态”。

这意味着：

- 外部接入继续统一走稳定 facade，不回退到旧的顶层平铺方法
- 阶段 A 可视为已完成，阶段 B / C 已形成稳定最小闭环
- 阶段 D 当前已完成：
  - `CapabilityManager`
  - `RenderBackendManager`
  - `WebGL` 后端抽离
  - 最小 `WebGPUBackend`
  - `CerebroEngine.create(...)` / `EngineKernel.create(...)` 异步启动链路
- 当前 `renderer.backend` 已支持：
  - `auto`
  - `webgl`
  - `webgpu`
- 当前已修复两个关键评审问题：
  - 显式 `webgpu` 请求不再静默降级到 `webgl`
  - `dispose()` 后 capability runtime features 会正确清空，不再残留 `backend:webgl` / `webgl2`
- 当前 `environment / postprocessing / shadow` 中残留的 WebGL 假设，已经改为显式能力分支与保守降级，不再在 WebGPU 路径中隐式说谎或直接炸掉
- 当前整包状态已验证通过：
  - `pnpm --filter @cerebro3d/core run typecheck`
  - `pnpm --filter @cerebro3d/core test`

当前最重要的判断是：阶段 D 已不再是“未开始”，而是“后端骨架已打通、配套能力矩阵待继续补齐”的状态。

## 下次建议从这里开始

### 推荐起点：继续推进阶段 D，而不是回到阶段 C 能力增强线

下次优先做这几件事：

1. 从阶段 D 的后续配套节点继续，优先补齐 WebGPU 下 `environment / postprocessing / shadow` 的正式能力边界。
   - 能正式支持的能力，就补实现与测试
   - 不能正式支持的能力，就补明确禁用语义、诊断事件和状态表达
2. 收口 `fallback` 策略。
   - 明确 `auto` 当前为什么仍优先 `webgl`
   - 补齐自动降级事件、降级原因和 diagnostics 摘要
   - 保持“显式请求不说谎、自动策略可保守回退”的原则
3. 建立最小 `feature` 配置骨架。
   - 为后续双后端灰度、能力开关和 plugin/高级能力预留入口
4. 文档继续和代码同步，但只同步中文文档即可，英文文档暂不需要跟进。

建议直接参考这几个文件开工：

- [docs/zh/cerebro3d-task-plan.md](./cerebro3d-task-plan.md)
- [docs/zh/cerebro3d-standards-alignment-check.md](./cerebro3d-standards-alignment-check.md)
- [packages/core/src/capabilities/CapabilityManager.ts](../../packages/core/src/capabilities/CapabilityManager.ts)
- [packages/core/src/render/RenderBackendManager.ts](../../packages/core/src/render/RenderBackendManager.ts)
- [packages/core/src/render/WebGPURenderBackend.ts](../../packages/core/src/render/WebGPURenderBackend.ts)
## 2026-04-11 增量更新

### 本轮新增完成

- 阶段 D 已继续推进并形成最小双后端闭环：
  - 新增 `CapabilityManager`
  - 新增 `RenderBackendManager`
  - 新增 `WebGLRenderBackend`
  - 新增 `WebGPURenderBackend`
- `RendererManager` 已改为基于后端抽象协作，而不是默认写死 WebGL。
- `CapabilityManager` 已修复 runtime feature 清理问题；`dispose()` 后不会再残留旧的 `backend:webgl` / `webgl2`。
- 显式 `renderer.backend = 'webgpu'` 已改为真实走 WebGPU backend；不支持时明确失败，不再静默降级。
- `EnvironmentManager`、`PostProcessingManager`、`ShadowManager` 已补 WebGL 假设收敛，改为显式能力分支与保守降级。
- 中文文档已同步：
  - `README.md`
  - `docs/zh/cerebro3d-standards-alignment-check.md`
  - `docs/zh/cerebro3d-task-plan.md`

### 当前代码验证结论

- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `20` 个测试文件、`96` 个测试全部通过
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
- `EnvironmentManager` 已继续补上背景 / 环境强度与水平旋转语义，playground 面板与环境遥测已同步接入，core 测试、typecheck 与 playground 构建均已通过。
- `MaterialManager` 最小材质闭环与 dogfood 已完成，材质层测试已通过。
- `HighlightManager` 最小高亮闭环与 dogfood 已完成，高亮层测试已通过。
- `TextureManager` 最小纹理闭环与 dogfood 已完成，纹理层测试已通过。
- `TextureManager` 已继续补上颜色 / 法线 / 粗糙度 / 金属度四个稳定贴图通道、单通道清理与按通道缓存隔离，playground、core 测试、typecheck 与构建均已通过。
- `AssetCacheManager` 最小缓存骨架已完成，缓存层测试已通过，并已接入纹理路径与远程模型 URL 路径。
- `AssetCacheManager` 已继续补上失败记录与重试后清理语义，缓存状态快照与测试已同步更新。
- 引擎销毁阶段对已加载模型的深度释放已补齐，相关缓存引用释放已通过测试。
- `TransformManager` 已正式接入稳定 facade，变换层 dogfood 与测试已通过。
- `TimeManager` + `AnimationManager` 第一条阶段 C 闭环已完成，时间/动画层 dogfood 与测试已通过。
- 动画随机过渡语义已扩展到 by-name 与 selection 两条链路，并升级为 `mode` 策略选项；playground 也已补纵向滚动，新增 facade / kernel / 测试均已通过。
- 动画随机过渡已进一步补上 `idle-only` 策略，可优先只在空闲 clip 中随机，相关 kernel 逻辑、类型与 playground 选项均已通过验证。
- 动画序列编排语义已完成，当前支持 `once / repeat-sequence` 两种稳定模式，并在状态快照中暴露 `sequenceCount / activeSequences`；相关 facade、kernel、测试与 playground 均已通过验证。
- 动画序列编排已继续补上 `iterationCount` 有限轮数控制，当前可显式控制序列总轮数，并在状态快照与事件载荷中暴露 `sequenceIteration / iterationCount`。
- 动画序列生命周期事件已完成，当前支持 `animationSequenceStarted / animationSequenceStepChanged / animationSequenceCompleted` 三类稳定事件，playground 已同步接入 dogfood。
- `ShadowManager` 第一条阶段 C 阴影视觉闭环已完成，阴影层 dogfood 与测试已通过。
- `ShadowManager` 高级阴影调参已完成，新增 facade、测试与 playground 参数面板均已通过验证。
- `PostProcessingManager` 第一条阶段 C 后处理闭环已完成，后处理层 dogfood 与测试已通过。
- `PostProcessingManager` 已进一步补上稳定组合预设，当前支持 `performance / clarity / cinematic`，并在手动调参后自动回落到 `custom` 语义；core 测试、typecheck 与 playground 构建均已再次通过。
- `PostProcessingManager` 已继续补上 `tone mapping / exposure / output color space` 输出控制，playground 面板与后处理遥测已同步接入，core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上稳定性能质量档位与 `resolution scale` 手动精调，当前支持 `performance / balanced / quality`；playground 面板、状态快照与测试已同步更新，core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上稳定 pass 排序语义，当前支持 `outline-before-bloom / bloom-before-outline`；playground 面板、状态快照与测试已同步更新，core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上稳定 Bloom 风格语义，当前支持 `subtle / balanced / dramatic`，并在手动调整 `strength / radius / threshold` 后自动回落到 `custom`；core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上稳定 Outline 风格语义，当前支持 `soft / balanced / bold`，并通过风格语义统一控制 hover / selection outline 强度；core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上稳定输出风格语义，当前支持 `neutral / vivid / filmic`，并在手动调整 `toneMapping / exposure / outputColorSpace` 后自动回落到 `custom`；core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上稳定视觉组合风格语义，当前支持 `technical / balanced / cinematic`，并统一收敛 `passOrder / bloom / outline / output` 等视觉组合，同时在手动调整这些子语义后自动回落到 `custom`；core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上稳定抗锯齿风格语义，当前支持 `disabled / balanced / refined`，并在手动切换 `FXAA` 开关后自动回落到 `custom`；core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上稳定分辨率策略，当前支持 `manual / auto-performance / auto-balanced / auto-quality`，并在状态快照中暴露 `effectiveResolutionScale`；core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上稳定 Outline 作用域语义，当前支持 `all / hover-only / selection-only`，可独立控制 hover / selection outline 是否进入后处理链路；core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上业务态视图模式语义，当前支持 `browse / inspect / present`，并通过 `engine.postprocessing.applyViewMode(mode)` 统一收敛业务视图切换；core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上基础语义追踪与恢复语义，当前通过 `semanticBase / overrideKeys` 暴露基础来源与叠加覆盖，并通过 `engine.postprocessing.restoreBaseSemantic()` 一键恢复基础组合；core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上差异自动收敛语义，当前 `overrideKeys` 反映的是“当前仍偏离基础语义的维度”而不是历史操作记录；当运行态重新回到基础组合时，会自动清空对应覆盖键并恢复基础标签；core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上子语义标签自动恢复能力，当前 `qualityProfile / bloomStyle / outputStyle / antiAliasingStyle` 在重新命中其稳定组合时会自动恢复标签；core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上 `visualStyle` 自动推导恢复能力，当前当后处理组合重新命中 `technical / balanced / cinematic` 稳定组合时会自动恢复视觉风格标签；core 测试、typecheck 与 playground 构建均已通过。
- `PostProcessingManager` 已继续补上 `viewMode` 自动推导恢复能力，当前当后处理组合重新命中 `browse / inspect / present` 稳定业务视图组合时会自动恢复视图模式标签；core 测试、typecheck 与 playground 构建均已通过。
- `GizmoManager` 第一条阶段 C 编辑增强闭环已完成，gizmo 层 dogfood 与测试已通过。
- `packages/core` 单测已统一收口到 `tests/` 目录，测试与源码职责边界更清晰。
- `apps/playground/src/App.vue` 已修复上一轮遗留的乱码文本，并保持阴影控制面板可正常构建。
- 本地类型检查、单测和 playground 构建均已通过。



## 2026-04-15 增量更新

### 本轮新增完成

- 阶段 D 已继续补齐后端选择与诊断摘要：
  - `CapabilitySummary` 新增 `selectionMode / selectionReason`
  - 已正式区分：
    - 显式请求
    - `auto` 选择 `webgl` 稳定默认值
    - `auto` 在 `webgl` 不可用时回退到 `webgpu`
- `RenderBackendManager` 已补正式事件语义：
  - `rendererAutoDefaultSelected`
  - `rendererFallbackApplied`
- 最小 `feature` 配置骨架已落地：
  - `config.features.environment.enabled`
  - `config.features.postprocessing.enabled`
  - `config.features.shadow.enabled`
- diagnostics snapshot 已新增 `featureConfig` 摘要，便于后续灰度、降级与能力排查。
- diagnostics snapshot 已新增 `recentDegradations` 结构化缓冲区，当前统一收口：
  - `renderer` auto fallback
  - `environment` feature-disabled / degraded
  - `postprocessing` feature-disabled / unsupported
  - `shadow` feature-disabled / unsupported
- `recentDegradations` 已开始承接更细粒度的运行时变化：
  - `environment.setEnvironmentMapFromURL(...)` 在 WebGPU 降级直通纹理路径时会写入 runtime degradation
  - `postprocessing` 在 unsupported / feature-disabled 状态下接收运行时语义切换时会写入 runtime degradation
  - `shadow` 在 unsupported / feature-disabled 状态下接收运行时开关与对象级操作时会写入 runtime degradation
- `EngineKernel` 已在启动期把已解析 feature 配置写入 diagnostics。

### 当前验证结论

- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `20` 个测试文件、`104` 个测试全部通过

### 下次建议从这里继续

1. 继续推进阶段 D 的正式能力实现，而不是回到阶段 C。
   - 优先把 `environment / postprocessing / shadow` 的 WebGPU 正式能力边界继续补齐。
2. 开始让最小 `feature` 配置骨架承接真实门控语义。
   - 先从双后端差异最明显的视觉能力做配置化启停和 diagnostics 对齐。
3. 若继续补 diagnostics，优先继续细化 `recentDegradations` 的 runtime 语义，而不是再扩散事件种类。

## 2026-04-17 PostProcessing 增量更新

### 本轮新增完成

- `PostProcessingManager` 已将 WebGPU 路径从整体 `unsupported` 收敛为正式 `degraded`
- 当前已稳定支持：
  - `toneMapping`
  - `toneMappingExposure`
  - `outputColorSpace`
  - `resolutionStrategy / resolutionScale / effectiveResolutionScale`
- WebGPU 下仍明确禁用 composer 依赖能力：
  - `Bloom`
  - `Outline`
  - `FXAA`
- `PostProcessingManager` 已不再只通过 `WebGLRenderer` 同步输出控制，而是改为基于 native renderer 的同类能力同步，便于 WebGPU 下复用统一 output controls
- runtime degradation 语义已细化为：
  - 仅在请求 composer-only 能力时写入 runtime degradation
  - 会在 context 中显式暴露 `limitedFields`

### 当前验证结论

- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过

### 下次建议从这里继续

1. 继续补齐 `shadow` 在 WebGPU 下的正式能力边界，判断是否存在可稳定沉淀的 `degraded` 子集
2. 继续把 `features.*.enabled` 从 diagnostics 摘要推进到真实运行时门控语义，并与 runtime support / diagnostics 对齐
3. 若继续补 diagnostics，优先继续细化 `recentDegradations` 的 action / context 粒度，而不是再扩散事件种类
## 2026-04-17 Shadow 增量更新

### 本轮新增完成

- `ShadowManager` 已确认可基于 three 的统一 renderer `shadowMap` 能力同时支持 `WebGLRenderer` 与 `WebGPURenderer`
- `ShadowManager` 在 `webgpu` 后端下已从“整体 disabled / unsupported”推进为正式 `native` 支持
- 当前 WebGPU 路径已验证可正常工作：
  - `shadowMap.enabled`
  - `shadowMap.type`
  - 主平行光 `castShadow`
  - 对象级 `castShadow / receiveShadow`
  - 阴影质量、bias、normalBias、coverage、maxDistance` 仍复用统一稳定语义
- 因 `shadow` 在 WebGPU 下已转为 native，相关 runtime degradation 不再针对 WebGPU 正常调用写入记录；仅保留 `feature-disabled` 或未解析 renderer 的降级记录

### 当前验证结论

- `pnpm --filter @cerebro3d/core exec vitest run tests/shadow-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过

### 下次建议从这里继续

1. 继续把 `features.*.enabled` 从 diagnostics 摘要推进到真实运行时门控语义
2. 继续补齐 `environment` 与 `postprocessing` 在 WebGPU 下的正式能力边界文档化与测试对齐
## 2026-04-17 Feature Gate 增量更新

### 本轮新增完成

- `EnvironmentManager` 已与 `PostProcessingManager` / `ShadowManager` 对齐到统一 feature gate 语义
- `environment` 在 `config.features.environment.enabled = false` 时，运行时接口现在统一表现为：
  - no-op
  - 保持状态不被意外改写
  - 写入 `feature-disabled` runtime degradation 记录
- `EngineModules` 已把 `environment` feature gate 显式传入模块构造，避免继续依赖分散的直接配置读取路径
- `CapabilityManager` 已开始承接更上层 feature gate 表达：
  - `capabilities.state.features` 会显式暴露 `feature:environment` / `feature:postprocessing` / `feature:shadow:disabled` 一类门控标记
  - `CapabilityManager.hasFeature(...)` 现已支持直接判断 `environment / postprocessing / shadow` 以及 `feature:*` 查询，不再只依赖底层 backend feature token
- `CapabilityManager` 现已进一步区分两层稳定语义：
  - `feature:*` 表示配置门控是否启用
  - `support:*` 表示真实运行时支持状态（`native / degraded / unsupported`）
  - bare feature 查询如 `hasFeature('environment')` 现在优先表达真实运行时是否可用，而不是仅表达配置已启用
- `EngineKernel` 已改为通过 `CapabilityManager` 暴露 `getCapabilityState()` / `hasFeature(...)`
  - 避免继续从 diagnostics 快照反向读取 capability 结果
  - 让 kernel / facade 的能力判断与 manager 真实门控语义保持一致
- `EngineKernel` 现已在 capability 读取与 diagnostics 快照前同步 `environment / postprocessing / shadow` 的 support state
  - `diagnostics.getSnapshot().features` 与 `capabilities.state.features` 现在都可包含 `support:*` token
- `EngineKernel` 已补齐一条 WebGPU 组合边界测试：
  - `environment = degraded`
  - `postprocessing = degraded`
  - `shadow = native`
  - 验证 `getCapabilityState()`、`hasFeature(...)` 与 `diagnostics.getSnapshot().features` 会一起对齐到对应 `support:*` token
- `EngineKernel` 已补齐一条 WebGPU disabled 组合边界测试：
  - `environment = disabled + unsupported`
  - `postprocessing = disabled + unsupported`
  - `shadow = enabled + native`
  - 同时验证 `feature:*:disabled`、`support:*:unsupported`、`featureConfig` 与 bare feature 查询会保持一致
- `EngineKernel` 已开始补齐 WebGPU mixed 组合边界测试：
  - `environment = disabled + unsupported`
  - `postprocessing = enabled + degraded`
  - `shadow = enabled + native`
  - 同时验证 mixed 组合下 `feature:*`、`support:*`、`featureConfig` 与 bare feature 查询会保持一致
- `EngineKernel` 已继续补齐另一条反向 WebGPU mixed 组合边界测试：
  - `environment = enabled + degraded`
  - `postprocessing = disabled + unsupported`
  - `shadow = enabled + native`
  - 继续验证 mixed 组合下 `feature:*`、`support:*`、`featureConfig` 与 bare feature 查询会保持一致
- `EngineKernel` 已继续补齐一条 `shadow disabled` 的 WebGPU mixed 组合边界测试：
  - `environment = enabled + degraded`
  - `postprocessing = enabled + degraded`
  - `shadow = disabled + unsupported`
  - 继续验证 mixed 组合下 `feature:*`、`support:*`、`featureConfig` 与 bare feature 查询会保持一致
- `CerebroEngine` facade 侧已补齐对应验证：
  - `engine.capabilities.state.features` 现已覆盖 feature gate 标记
  - `engine.capabilities.hasFeature('environment' / 'shadow' / 'feature:*')` 已有稳定门面测试
- `CerebroEngine` facade 侧已补齐 WebGPU 组合矩阵验证：
  - `engine.environment.state.support = degraded`
  - `engine.postprocessing.state.support = degraded`
  - `engine.shadow.state.support = native`
  - 同时验证 `engine.capabilities.state.features`、`engine.capabilities.hasFeature(...)` 与 `engine.diagnostics.getSnapshot().features` 会一起对齐到对应 `support:*` token
- `CerebroEngine` facade 侧已补齐 WebGPU disabled 组合矩阵验证：
  - `engine.environment.state.support = unsupported`
  - `engine.postprocessing.state.support = unsupported`
  - `engine.shadow.state.support = native`
  - 同时验证 `engine.capabilities.state.features`、`engine.capabilities.hasFeature(...)` 与 `engine.diagnostics.getSnapshot().featureConfig / features` 会一起对齐到 disabled 语义
- `CerebroEngine` facade 侧已开始补齐 WebGPU mixed 组合矩阵验证：
  - `engine.environment.state.support = unsupported`
  - `engine.postprocessing.state.support = degraded`
  - `engine.shadow.state.support = native`
  - 同时验证 `engine.capabilities.state.features`、`engine.capabilities.hasFeature(...)` 与 `engine.diagnostics.getSnapshot().featureConfig / features` 会一起对齐到 mixed 语义
- `CerebroEngine` facade 侧已继续补齐另一条反向 WebGPU mixed 组合矩阵验证：
  - `engine.environment.state.support = degraded`
  - `engine.postprocessing.state.support = unsupported`
  - `engine.shadow.state.support = native`
  - 同时验证 `engine.capabilities.state.features`、`engine.capabilities.hasFeature(...)` 与 `engine.diagnostics.getSnapshot().featureConfig / features` 会一起对齐到反向 mixed 语义
- `CerebroEngine` facade 侧已继续补齐一条 `shadow disabled` 的 WebGPU mixed 组合矩阵验证：
  - `engine.environment.state.support = degraded`
  - `engine.postprocessing.state.support = degraded`
  - `engine.shadow.state.support = unsupported`
  - 同时验证 `engine.capabilities.state.features`、`engine.capabilities.hasFeature(...)` 与 `engine.diagnostics.getSnapshot().featureConfig / features` 会一起对齐到 `shadow disabled` mixed 语义
- `CapabilityManager` 已补齐独立契约测试：
  - probe 阶段会显式暴露 `feature:*` 配置门控标记
  - resolve backend 后仍保持 feature gate 标记与 backend capability token 对齐
  - `toRendererDiagnosticsState(...)` / `toCurrentRendererDiagnosticsState(...)` 输出的 features / capabilities 与 capability state 保持一致
- `CerebroEngine` facade 侧已继续补齐 `support:*` 语义验证：
  - `engine.capabilities.state.features` 现已覆盖 `support:environment:native` / `support:postprocessing:native` / `support:shadow:unsupported`
  - `engine.capabilities.hasFeature('support:*')` 的用户视角断言已落地
- `EngineKernel` 与 `CerebroEngine` facade 已继续补齐余下三种 WebGPU feature gate 组合：
  - `environment = disabled + unsupported` / `postprocessing = disabled + unsupported` / `shadow = disabled + unsupported`
  - `environment = disabled + unsupported` / `postprocessing = enabled + degraded` / `shadow = disabled + unsupported`
  - `environment = enabled + degraded` / `postprocessing = disabled + unsupported` / `shadow = disabled + unsupported`
  - 当前 `environment / postprocessing / shadow` 三个开关的 `2^3 = 8` 种 WebGPU 组合，已在 `EngineKernel` 与 `CerebroEngine` 两侧完整覆盖 capability、bare feature、`support:*` 与 diagnostics 对齐验证

### 当前验证结论

- `pnpm --filter @cerebro3d/core exec vitest run tests/environment-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/capability-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/render-backend-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/cerebro-engine.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`125` 个测试全部通过

### 下次建议从这里继续

1. 继续收口 `environment / postprocessing` 在 WebGPU 下的正式能力边界文档、约束说明与 diagnostics 语义，对外明确哪些是 `degraded` 子集、哪些仍属于禁用能力
2. 在 manager 运行时动作层继续补细粒度验证，重点覆盖 feature-disabled / degraded 场景下的 no-op、状态保持与 degradation 记录边界

## 2026-04-24 Environment Runtime Boundary 增量更新

### 本轮新增完成

- `EnvironmentManager` 的 WebGPU `degraded` runtime degradation 语义已继续收口，不再把所有环境动作都笼统记为降级
- 当前已明确：
  - `setEnvironmentMapFromURL(...)` 在 WebGPU / unresolved backend 下走无 PMREM 直通环境贴图路径时，仍会写入 `degraded` runtime degradation
  - `setBackgroundColor(...)`
  - `setBackgroundMapFromURL(...)`
  - `setBackgroundIntensity(...)`
  - `setEnvironmentIntensity(...)`
  - `setBackgroundRotationDegrees(...)`
  - `setEnvironmentRotationDegrees(...)`
  - 以上已纳入 `degraded` 可用子集的动作，不再额外制造 runtime degradation 噪音
- `EnvironmentManager` 已补齐对应 manager 层测试：
  - WebGPU `degraded` 下背景贴图与强度 / 旋转调节可正常生效
  - diagnostics 不会因为这些已支持动作写入额外 runtime degradation

### 当前验证结论

- `pnpm --filter @cerebro3d/core exec vitest run tests/environment-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`126` 个测试全部通过

### 下次建议从这里继续

1. 继续收口 `postprocessing` 在 WebGPU 下的正式能力边界，把 composer-only 受限子集与 output / resolution 稳定子集明确写入文档与测试
2. 继续沿 manager 运行时动作层补细粒度验证，优先覆盖 `postprocessing` 的 state retention、limitedFields 与 diagnostics 去噪边界

## 2026-04-24 PostProcessing Runtime Boundary 增量更新

### 本轮新增完成

- `PostProcessingManager` 的 WebGPU `degraded` 运行时边界已继续收口：
  - `passOrder`
  - `outlineScope`
  - 以上正式归入 composer-only 受限子集，不再在 WebGPU `degraded` 快照里继续表现为已生效状态
- `PostProcessingManager` 的 runtime limited 字段集合已继续补齐：
  - `passOrder`
  - `outlineScope`
  - diagnostics 在 WebGPU `degraded` 下会显式把这两类受限动作写入 `limitedFields`
- degradation 去重签名已继续补到包含 context：
  - 避免不同 runtime 受限动作共用 `state-update` action 时被误合并成一条 diagnostics
  - `passOrder` 与 `outlineScope` 这类不同受限动作现在可以各自留下独立 runtime degradation 记录
- `PostProcessingManager` 已补齐对应 manager 层测试：
  - WebGPU `degraded` 下请求 `bloom-before-outline`
  - WebGPU `degraded` 下请求 `selection-only` outline scope
  - 状态会回落到当前可用边界，diagnostics 也会分别暴露对应 `limitedFields`
- `EngineKernel` 与 `CerebroEngine` facade 已继续补齐对应上层契约测试：
  - WebGPU `degraded` 下 `postprocessing.state` 不再继续暴露 composer-only `passOrder / outlineScope` 的伪生效状态
  - `outputStyle / toneMapping / resolution` 等 stable subset 仍会通过 kernel / facade 稳定对外暴露

### 当前验证结论

- `pnpm --filter @cerebro3d/core exec vitest run tests/post-processing-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/cerebro-engine.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`129` 个测试全部通过

### 下次建议从这里继续

1. 继续把 `postprocessing` 的 WebGPU stable subset / disabled subset 整理成更正式的外部约束说明，并补到 facade / kernel 联动验证
2. 继续沿 manager 运行时动作层补细粒度验证，优先覆盖 `feature-disabled`、`unknown backend` 与 future backend fallback feature gate 的 diagnostics 边界
## 2026-04-24 PostProcessing Unknown Backend Boundary 增量更新

### 本轮新增完成

- `PostProcessingManager` 在 `unknown` backend 下的 `unsupported` 运行时边界已继续收紧为真正的 neutral / no-op 语义
- 不再只把 `enabled` 强制回落为 `false`，现在会整体回落到中性默认快照，避免在 backend 尚未解析完成时继续对外暴露伪生效的：
  - `outputStyle / toneMapping / outputColorSpace`
  - `resolutionStrategy / resolutionScale / effectiveResolutionScale`
  - `passOrder / outlineScope`
  - `bloom / outline / FXAA` 相关状态
- `PostProcessingManager` 默认快照已抽成统一工厂，避免初始状态与 unsupported 回落状态出现双份默认值来源
- `PostProcessingManager` 的 `runtime limitedFields` 已继续补齐 unknown backend 语义
  - 当 backend 未解析时，请求 preset / output / resolution 等运行时动作会显式写入 `unsupported` degradation
  - `limitedFields` 会准确暴露未实际生效的稳定字段，避免 diagnostics 只覆盖 composer-only 子集
- `EngineKernel` 与 `CerebroEngine` facade 已补齐对应上层契约测试
  - unknown backend 下 `postprocessing.state` 会保持 neutral 状态
  - `hasFeature('postprocessing')` 会稳定返回 `false`
  - `support:postprocessing:unsupported` 与 diagnostics snapshot 保持联动一致

### 当前验证结论

- `pnpm --filter @cerebro3d/core exec vitest run tests/post-processing-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/cerebro-engine.test.ts` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`132` 个测试全部通过

### 下次建议从这里继续

1. 继续把 `postprocessing` 的 stable subset / disabled subset / unsupported subset 整理成统一对外约束表述，避免文档中只零散描述 WebGPU `degraded`
2. 继续沿 `environment / postprocessing / shadow` 三个 manager 统一补 runtime state-retention 与 diagnostics 去噪边界，优先覆盖 backend 解析中途切换与 future fallback 场景
## 2026-04-24 Unresolved Backend Managed Boundary 增量更新

### 本轮新增完成

- 已补齐 unresolved backend 下三类 managed feature 的联动边界：
  - `environment = degraded`
  - `postprocessing = unsupported`
  - `shadow = unsupported`
- `EnvironmentManager` 已补齐 manager 层运行时验证
  - backend 尚未解析时仍允许背景图、环境图与强度/旋转等稳定动作生效
  - `environmentMap` 仍走 direct texture path
  - runtime degradation 仅在 `setEnvironmentMapFromURL(...)` 这类真实受限动作上记录
- `EngineKernel` 与 `CerebroEngine` facade 已补齐 unresolved backend 混合契约测试
  - `hasFeature('environment') === true`
  - `hasFeature('postprocessing') === false`
  - `hasFeature('shadow') === false`
  - `support:environment:degraded / support:postprocessing:unsupported / support:shadow:unsupported` 与 diagnostics snapshot 保持联动一致

### 当前验证结论

- `pnpm --filter @cerebro3d/core exec vitest run tests/environment-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/cerebro-engine.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`135` 个测试全部通过

### 下次建议从这里继续

1. 继续把 `environment / postprocessing / shadow` 在 `native / degraded / unsupported` 三类边界上的稳定子集整理成统一约束说明，避免规则散落在 manager 与测试中
2. 继续沿 backend 解析中途切换、future fallback 与 runtime diagnostics 去噪三条线收口 D 阶段剩余边界
## 2026-04-24 Shadow Unknown Backend Boundary 增量更新

### 本轮新增完成

- `ShadowManager` 在 `unknown` backend 下的 `unsupported` 运行时边界已继续收紧为统一 no-op 语义
  - 之前对象级 `cast/receive` 操作已是 no-op
  - 本轮继续把全局调参也收口为 no-op：
    - `setQuality(...)`
    - `setBias(...)`
    - `setNormalBias(...)`
    - `setCoverage(...)`
    - `setMaxDistance(...)`
- 这样在 shadow-capable renderer 尚未解析完成时，不会继续对外暴露伪生效的全局阴影调参状态
- `ShadowManager` 已补齐 manager 层 unknown backend 验证
  - `enabled / quality / bias / normalBias / coverage / maxDistance` 会保持中性默认状态
  - runtime diagnostics 会继续记录 `unsupported` degradation，便于定位 why no-op

### 当前验证结论

- `pnpm --filter @cerebro3d/core exec vitest run tests/shadow-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts tests/cerebro-engine.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`136` 个测试全部通过

### 下次建议从这里继续

1. 继续把 `environment / postprocessing / shadow` 在 `native / degraded / unsupported` 三类边界上的稳定子集整理成统一外部约束说明
2. 继续沿 backend 解析中途切换、future fallback 与 diagnostics 去噪三条线收口 D 阶段剩余边界
## 2026-04-24 Managed Feature Runtime Boundary Matrix

### 当前统一约束

- `environment`
  - `native`
    - `webgl` 下背景图、环境图、PMREM、强度、旋转等语义全部按稳定路径生效
  - `degraded`
    - `webgpu / unknown` 下保留稳定子集：
      - `setBackgroundColor(...)`
      - `setBackgroundMapFromURL(...)`
      - `setEnvironmentMapFromURL(...)`
      - `setBackgroundIntensity(...)`
      - `setEnvironmentIntensity(...)`
      - `setBackgroundRotationDegrees(...)`
      - `setEnvironmentRotationDegrees(...)`
    - `environmentMap` 继续走 direct texture path
    - `PMREM` 不可用
    - runtime degradation 仅在 `setEnvironmentMapFromURL(...)` 发生 direct texture fallback 时记录
  - `unsupported`
    - 当前仅在 `feature-disabled` 下出现
    - 对外保持 no-op

- `postprocessing`
  - `native`
    - `webgl` 下 composer、bloom、outline、FXAA、output、resolution 全部按稳定路径生效
  - `degraded`
    - `webgpu` 下保留稳定子集：
      - `setEnabled(...)`
      - `applyOutputStyle(...)`
      - `setToneMapping(...)`
      - `setToneMappingExposure(...)`
      - `setOutputColorSpace(...)`
      - `setResolutionStrategy(...)`
      - `setResolutionScale(...)`
    - composer-only 子集被强制 neutral：
      - `passOrder = 'outline-before-bloom'`
      - `outlineScope = 'all'`
      - `bloom / outline / FXAA` 相关状态保持关闭
  - `unsupported`
    - `unknown backend` 与 `feature-disabled` 下统一回落到 neutral 默认快照
    - 对外保持 no-op
    - `hasFeature('postprocessing') === false`

- `shadow`
  - `native`
    - `webgl / webgpu` 下只要 active renderer 暴露稳定 `shadowMap` 能力，即按稳定路径生效
  - `degraded`
    - 当前无正式 degraded 子集
  - `unsupported`
    - `unknown backend` 与 `feature-disabled` 下统一保持 neutral 默认状态：
      - `enabled = false`
      - `quality = 'medium'`
      - `bias = -0.0006`
      - `normalBias = 0.01`
      - `coverage = 40`
      - `maxDistance = 200`
    - 对象级与全局调参统一 no-op
    - `hasFeature('shadow') === false`

### 当前收口状态

- `manager / kernel / facade / diagnostics` 四层语义已开始对齐到这张边界表
- 剩余差距已主要收口到：
  - backend 解析中途切换
  - future fallback
  - diagnostics 去噪与去重的一致性
## 2026-04-24 Capability Transition Semantics 增量更新

### 本轮新增完成

- `CapabilityManager` 已补齐 managed support 从 unresolved probe state 过渡到 resolved backend 的状态迁移测试
- 当前已明确保证：
  - unresolved 阶段写入的 `support:*` 标记会参与 bare feature 语义判断
  - backend 解析完成后，新的 managed support 会覆盖旧 support 状态
  - 旧的 `support:*:unsupported` 标记不会在解析后的 capability state / diagnostics 投影中残留
- 这意味着当前 `CapabilityManager` 已可稳定承接：
  - `unknown -> webgpu`
  - 先 mixed support，再 resolve，再二次 support sync
  - bare feature / `support:*` / diagnostics state 三者联动切换

### 当前验证结论

- `pnpm --filter @cerebro3d/core exec vitest run tests/capability-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts tests/cerebro-engine.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`137` 个测试全部通过

### 下次建议从这里继续

1. 继续把 backend 解析中途切换语义从 `CapabilityManager` 单测扩展到更贴近真实启动链路的 `RenderBackendManager + EngineKernel` 联动场景
2. 继续沿 future fallback 与 diagnostics 去噪两条线收口 D 阶段剩余边界
## 2026-04-24 Managed Support Cleanup Semantics 增量更新

### 本轮新增完成

- 已补齐 resolved renderer backend 在 `dispose()` 后的 managed support 清理语义
- `CapabilityManager` 新增统一清理入口，用于在 renderer backend 已失效时移除旧的 `support:*` 状态
- `RenderBackendManager.dispose()` 现在会先清理 managed support，再把 renderer diagnostics 回落到 probe-only 状态
- 当前已明确保证：
  - backend dispose 后不会在 diagnostics snapshot 中残留旧的
    - `support:environment:*`
    - `support:postprocessing:*`
    - `support:shadow:*`
  - dispose 后 diagnostics 会回到：
    - `backend = 'unknown'`
    - 保留 probe features
    - 清空 resolved runtime backend features
    - 清空 managed runtime support markers

### 当前验证结论

- `pnpm --filter @cerebro3d/core exec vitest run tests/capability-manager.test.ts tests/render-backend-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts tests/cerebro-engine.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`138` 个测试全部通过

### 下次建议从这里继续

1. 继续把 backend 解析/回退/dispose 三段链路整理成统一状态机说明，减少边界语义散落
2. 继续沿 future fallback 与 runtime diagnostics 去噪两条线推进 D 阶段剩余收口
## 2026-04-24 Backend Lifecycle State Machine 增量更新

### 本轮新增完成

- 已补齐 `RenderBackendManager` 的 `dispose -> re-init` 真实回归测试。
- 当前已明确保证：
  - 首次 resolved backend 运行时写入的 `support:*` 标记会在 `dispose()` 后被清空。
  - `dispose()` 后再次 `init()` 时，diagnostics 会以新的 runtime feature 快照重建，不会串留旧的 `precision:*` 或旧 `support:*` token。
  - `rendererInitialized / rendererDisposed` 事件时序可以按真实生命周期观察，便于后续继续收口 fallback / restart diagnostics。
- 已补齐 `EngineKernel` 联动回归测试：
  - 当 `EnvironmentManager / PostProcessingManager / ShadowManager` 的 runtime support 从 unresolved/unsupported 切换到 resolved runtime state 时，下一次 `getCapabilityState()` 与 `getDiagnosticsSnapshot()` 会同步刷新。
  - 旧的 `support:postprocessing:unsupported`、`support:shadow:unsupported` 等 token 会被新的 `support:*` 状态覆盖，不会在 kernel / diagnostics 投影中残留。

### 当前可作为下次继续的统一状态机说明

- `probe`
  - 来源：`CapabilityManager.init()`
  - 语义：只有环境探测 probe features 和 `feature:*` 配置门控标记，还没有 resolved runtime backend。
- `resolved`
  - 来源：`RenderBackendManager.init() -> resolveBackend(...)`
  - 语义：backend runtime features 写入 capability state，后续 `EngineKernel.syncManagedCapabilityDiagnostics()` 再把 `support:*` 投影到 diagnostics。
- `disposed`
  - 来源：`RenderBackendManager.dispose()`
  - 语义：先清空 managed support，再回落到 `backend = unknown` 的 probe-only snapshot，避免残留 resolved runtime features。
- `re-init`
  - 来源：backend dispose 后再次 `init()`
  - 语义：必须完全以新的 runtime info 和 managed support 重新构建 capability / diagnostics，不得依赖上一次的缓存 token。

### 当前验证结论

- `pnpm --filter @cerebro3d/core exec vitest run tests/render-backend-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`139` 个测试全部通过

### 下次建议从这里继续

1. 继续补齐 `future fallback` 场景，例如某次 resolved backend 失效后的 secondary fallback 时序与 diagnostics 去噪边界。
2. 继续把 backend lifecycle state machine 收敛到更正式的开发规范表述层，减少后续功能变更时的语义回归。
## 2026-04-24 Fallback Diagnostics Denoise 增量更新

### 本轮新增完成

- 已给 `DiagnosticsManager.recordDegradation()` 增加“连续同签名 degradation 去重”语义。
- 当前规则是：
  - 相邻两条 degradation 如果 `module / target / kind / backend / reason / phase / context` 完全一致，则后一条不再重复写入。
  - `recordEvent()` 仍然保留完整生命周期事件，不做这类去重。
- 已补齐两条回归测试：
  - `DiagnosticsManager` 单测验证：相同 degradation 连续写入时只保留一条，但事件仍会完整保留。
  - `RenderBackendManager` 单测验证：auto fallback 在 `dispose -> re-init` 的重启周期里，如果连续命中同一个 fallback，`rendererFallbackApplied` 事件仍会保留两次，但 `recentDegradations` 里的 fallback degradation 只保留一条。

### 当前收口后的 diagnostics 语义

- `recentEvents`
  - 保留生命周期时序，可用于确认 init / dispose / fallback 实际发生了几次。
- `recentDegradations`
  - 更偏“当前重要降级轨迹摘要”，连续完全相同的 degradation 不再重复堆叠。
- 这意味着 backend restart / fallback 验证时：
  - 看“发生了几次”优先读 `recentEvents`
  - 看“当前有哪些降级轨迹”优先读 `recentDegradations`

### 当前验证结论

- `pnpm --filter @cerebro3d/core exec vitest run tests/diagnostics-manager.test.ts tests/render-backend-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`142` 个测试全部通过

### 下次建议从这里继续

1. 继续补 secondary fallback / future fallback 场景，确认在多次 backend 切换下 `recentEvents` 与 `recentDegradations` 的职责边界仍然稳定。
2. 继续检查是否还存在需要按同样策略去噪的 runtime degradation 场景，但要避免误吞真实生命周期事件。
## 2026-04-24 Secondary Init Failure Fallback 增量更新

### 本轮新增完成

- 已将 `RenderBackendManager` 的 fallback 语义从“仅选择阶段 fallback”推进到“`auto` 模式下的初始化失败 secondary fallback”。
- 当前新规则：
  - `renderer.backend = 'auto'` 时，如果主选 backend 在 `init()` 阶段失败，且另一后端已被 capability probe 判定为可用，则允许自动回退到备用 backend。
  - `renderer.backend = 'webgl' | 'webgpu'` 的显式请求仍保持“失败即失败”，不偷偷改成另一后端。
- 当前已新增两类 selection reason：
  - `auto-fallback-webgpu-when-webgl-init-failed`
  - `auto-fallback-webgl-when-webgpu-init-failed`
- fallback reason 现在会明确带出：
  - 哪个 backend 初始化失败
  - 回退到了哪个 backend
  - 原始初始化错误消息

### 当前验证到的具体行为

- `auto` 且主选 `webgl` 初始化失败时：
  - 会自动回退到 `webgpu`
  - `capabilities.selectionMode = 'auto-fallback'`
  - `capabilities.selectionReason = 'auto-fallback-webgpu-when-webgl-init-failed'`
  - `rendererFallbackApplied` 事件与 fallback degradation 摘要都会保留
- 显式 `webgl` 初始化失败时：
  - 不会回退到 `webgpu`
  - 仍按原错误直接抛出
  - diagnostics 不会伪造 fallback 事件或 fallback degradation

### 当前验证结论

- `pnpm --filter @cerebro3d/core exec vitest run tests/render-backend-manager.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`144` 个测试全部通过

### 下次建议从这里继续

1. 继续补更贴近真实链路的 secondary fallback 场景，例如 backend 初始化失败后 manager support / kernel diagnostics 是否同步刷新。
2. 继续评估 backend 内部创建失败记录的 error 级别与摘要语义，确认“已恢复的 init failure”在 diagnostics 中是否还需要更细分的 recovered 信号。
## 2026-04-24 Secondary Fallback Kernel Facade Alignment 增量更新

### 本轮新增完成

- 已把 secondary init-failure fallback 的验证从 `RenderBackendManager` 扩到 `EngineKernel` 与 `CerebroEngine` facade 视角。
- 当前已明确保证：
  - `EngineKernel.getCapabilityState()` 可以稳定读到
    - `selectionMode = 'auto-fallback'`
    - `selectionReason = 'auto-fallback-webgpu-when-webgl-init-failed'`
    - `fallbackApplied = true`
    - 带原始 init failure 信息的 `fallbackReason`
  - `EngineKernel.getDiagnosticsSnapshot()` 会保留同一组 secondary fallback 摘要，不会在 kernel 投影层丢失。
  - `CerebroEngine` facade 侧通过
    - `engine.capabilities.state.summary`
    - `engine.diagnostics.getSnapshot()`
    也能读到同一组 secondary fallback 语义。
- facade 侧还补齐了 diagnostics 三条通道的可见性验证：
  - `recentDegradations` 中的 renderer fallback 摘要
  - `recentEvents` 中的 `rendererFallbackApplied`
  - `recentErrors` 中的初始失败 backend 错误记录

### 当前收口后的外部契约

- manager 层
  - 决定 secondary fallback 是否发生，以及 fallback reason 如何生成。
- kernel 层
  - 负责把 fallback summary 与 runtime support 一起投影成稳定 capability / diagnostics 快照。
- facade 层
  - 不得丢失 fallback summary、event、degradation、error 中的任一条关键诊断线索。

### 当前验证结论

- `pnpm --filter @cerebro3d/core exec vitest run tests/engine-kernel.test.ts tests/cerebro-engine.test.ts` 通过
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`146` 个测试全部通过

### 下次建议从这里继续

1. 继续收口 recovered init failure 的语义，评估已恢复场景下 `recentErrors` 是否还需要额外 recovered 标识或关联 event。
2. 继续补 secondary fallback 与 managed support 切换共同出现时的更贴近真实启动链路测试，避免诊断摘要与 support token 发生时序错位。
## 2026-04-27 Recovered Init Failure Diagnostics 增量更新

### 本轮新增完成

- 已补 `DiagnosticsManager.markMostRecentErrorRecovered(...)`，用于在 secondary fallback 成功后，把最近一条匹配的 init failure 错误标记为“已恢复”。
- 已补 `rendererInitFailureRecovered` 事件，用于在 secondary fallback 成功后显式记录“初始化失败已被回退恢复”的生命周期时序。
- `CerebroErrorPayload` 现已支持：
  - `recovered`
  - `recoveredBy`
  - `recoveryReason`
- 当前落地规则：
  - backend 自身初始化失败时，仍保留原始错误记录；
  - 如果后续 `RenderBackendManager` 通过 secondary fallback 成功恢复，则会把对应 backend init error 标记为 recovered，而不是静默抹掉。

### 当前诊断语义

- `recentErrors`
  - 现在既能表达“发生过失败”，也能表达“这个失败后来是否已被恢复接住”。
- `recentEvents`
  - 继续负责表达生命周期时序，例如 `rendererFallbackApplied` 与 `rendererInitFailureRecovered`。
- `recentDegradations`
  - 继续负责表达更稳定的 fallback / degradation 摘要。

### 当前验证结论

- `tests/diagnostics-manager.test.ts` 已补 recovered error 标记验证
- `tests/render-backend-manager.test.ts` 已补 recovered event 验证
- `tests/engine-kernel.test.ts` 已补 secondary init-failure fallback 下 managed support token 对齐验证
- `tests/cerebro-engine.test.ts` 已补 facade diagnostics 对 recovered event 的可见性验证
- `tests/engine-kernel.test.ts` 已补 “recovered fallback diagnostics + managed support 刷新” 联动验证，确认后续 support token 刷新不会覆盖 `rendererInitFailureRecovered` 事件与 recovered error。
- `tests/cerebro-engine.test.ts` 已补 facade 动态读取路径上的 “recovered fallback diagnostics + managed support 刷新” 联动验证，确认门面 getter 不会在后续读取时丢失 recovered diagnostics 语义。
- `tests/event-bus.test.ts` 与 `tests/engine-kernel.test.ts` 已补 recovered 语义边界验证，明确 `EventBus` 监听器错误隔离与 `EngineKernel` cleanup fallback 虽然会继续推进后续流程，但不应被分类为 recovered failure。
- `RenderBackendManager` 现已把 fallback event / degradation 的稳定上下文补齐为：
  - `recoveredInitFailure`
  - `failedBackend`
  - `fallbackBackend`
  这样无需新增 degradation kind，也能在 `recentDegradations` 中稳定区分“能力探测回退”和“初始化失败后已恢复的回退”。
- `tests/diagnostics-manager.test.ts` 已补签名级验证，确认即使 `kind = 'fallback'` 与 `backend` 相同，只要 `recoveredInitFailure / failedBackend / fallbackBackend / selectionReason` 不同，`recentDegradations` 仍会保留两条独立摘要。
- 基于当前实现与测试覆盖，D 阶段现阶段结论是：暂不引入单独的 recovered degradation kind，先维持 `fallback + context` 方案。
- 已补 recovered restart 回归验证：
  - `tests/render-backend-manager.test.ts` 现已覆盖“重复发生 init-failure recovered fallback 的 restart 周期”。
  - 当前已明确保证：`recentEvents` 保留真实发生次数，`recentDegradations` 对完全相同的 recovered fallback 摘要继续去重，`recentErrors` 保留每次原始 init failure 且分别标记为 recovered。
- `tests/diagnostics-manager.test.ts` 现已补“多条匹配错误时只标记最近一条 recovered”验证，进一步钉住 `markMostRecentErrorRecovered(...)` 的最近匹配语义。
- 已补 future-fallback 负向边界验证：
  - `tests/render-backend-manager.test.ts` 现已覆盖“`auto` 解析到 `webgpu` 且 `webgpu.init()` 失败、同时不存在可用替代 backend”场景。
  - 当前已明确保证：这类失败必须直接暴露原始 init failure，不能伪造 `rendererFallbackApplied`、`rendererInitFailureRecovered` 或 renderer fallback degradation。
- 已继续把上述负向边界扩到 manager 之上的读取层：
  - `tests/engine-kernel.test.ts` 现已覆盖“unrecovered init failure + unresolved support sync”场景。
  - `tests/cerebro-engine.test.ts` 现已覆盖 facade 读取同一场景时的负向边界。
  - 当前已明确保证：即使 `EngineKernel` / facade 后续继续同步 `support:*` token，也不得伪造 fallback / recovered diagnostics，必须继续直接暴露原始 `WebGPU` init failure。
- 已把当前稳定下来的 D 阶段契约沉淀进正式规范：
  - `docs/zh/standards/cerebro3d-sdk-development-guidelines.md`
  - `docs/zh/standards/cerebro3d-error-diagnostics-guidelines.md`
  - `docs/zh/standards/README.md`
- 正式规范当前已覆盖：
  - backend lifecycle state machine（`probe / resolved / disposed / re-init`）
  - explicit backend 与 `auto` fallback 契约
  - `recentEvents / recentErrors / recentDegradations` 职责边界
  - recovered failure 适用范围与 fallback 摘要最小上下文字段
- `pnpm --filter @cerebro3d/core run typecheck` 通过
- `pnpm --filter @cerebro3d/core test` 通过
- 当前 `packages/core` 测试结果为 `21` 个测试文件、`156` 个测试全部通过

### recovered 横向排查结论

- 已补做运行期 recovery 横向排查，重点覆盖：
  - `ModelLoaderManager`
  - `TextureManager`
  - `EnvironmentManager`
  - `PostProcessingManager`
  - `ShadowManager`
  - `RenderLoopManager`
  - `AssetCacheManager`
  - 以及已补过边界验证的 `EventBus` / `EngineKernel` cleanup fallback
- 当前结论已收敛为：除 `RenderBackendManager` 的 secondary init-failure fallback 外，尚未发现第二类“原始失败后来被另一条成功路径真正接住”的 runtime recovery 链路。
- 这些模块当前的异常语义主要仍是以下几类，而不是 recovered：
  - failure-only：例如模型 / 纹理 / 环境资源加载失败后直接抛错
  - degradation / unsupported：例如 `EnvironmentManager`、`PostProcessingManager`、`ShadowManager` 的能力降级或 no-op
  - isolation：例如 `EventBus` listener error isolation
  - cleanup fallback：例如 `EngineKernel.safeCleanupAfterInitializationFailure()`
- 因此当前 D 阶段的 recovered diagnostics 契约可以明确限定为：
  - 只适用于 renderer secondary init-failure fallback
  - 只有同时满足“原始失败确实发生过”且“后来被另一条成功路径真正接住”时，才继续复用 `recovered / recoveredBy / recoveryReason`

### 当前阶段结论

1. D 阶段主线能力、关键正向路径、关键负向边界与正式规范当前都已基本到位，可视为主线完成。
2. 如后续继续停留在 D 线，重点已从“补主功能”转为“维护既有契约、避免 backend lifecycle / fallback / recovered 语义回归”。
3. 如果后续新增其他 runtime recovery 链路，只有在满足当前 recovered 定义时，才沿用这套 diagnostics 契约。
4. 如果后续平台侧出现必须按 degradation kind 分桶 recovered fallback 的需求，再回头评估是否需要把当前 `fallback + context` 升级成单独 kind。
