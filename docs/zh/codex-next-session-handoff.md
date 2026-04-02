# Codex 下次续接记录

更新时间：2026-04-03

## 今天完成的内容

### 1. `packages/core` 注释与文档风格整理

- 为 `packages/core` 对外 API 补齐了中文文档注释。
- 为 `lifecycle / diagnostics / render` 中关键策略点补了“为什么这样做”的中文注释。
- 保持内部简单逻辑不过度注释，整体风格更接近工业 SDK。

### 2. SDK 公共边界收敛

- 收敛了 [packages/core/src/index.ts](../../packages/core/src/index.ts) 的根入口导出。
- 在 [packages/core/package.json](../../packages/core/package.json) 中增加了 `exports`，将包级公共入口显式收敛到 `@cerebro3d/core` 根入口。
- 补齐了事件、诊断、配置、资源扩展名等业务侧会直接使用的公共类型导出。

### 3. `CerebroEngine` 第一版 facade 收敛

当前 `CerebroEngine` 已具备以下稳定子门面：

- `engine.assets`
  - `loadLocalModel(file)`
  - `loadModelFromURL(url, extension?)`
  - `clear()`
- `engine.helpers`
  - `setGridVisible(visible)`
  - `setAxesVisible(visible)`
- `engine.render`
  - `canvas`
  - `viewport`
  - `resize()`
- `engine.events`
  - `on(event, handler)`
  - `off(event, handler)`
- `engine.camera`
  - `state`

同时保留了原有平铺方法作为兼容层，例如：

- `loadLocalModel`
- `loadModelFromURL`
- `setGridVisible`
- `setAxesVisible`
- `resize`
- `clearModels`
- `on`
- `off`

### 4. 内部能力补齐

- `EngineKernel` 增加了：
  - 显式 URL 扩展名加载支持
  - `clearModels()` 已加载模型清理
  - 视口手动同步
  - 画布元素访问
  - 相机状态快照
  - facade 所需的事件订阅桥接
- `playground` 已开始用新 facade 做第一轮 dogfood：
  - `engine.assets.loadLocalModel(...)`
  - `engine.helpers.setGridVisible(...)`

## 当前状态判断

当前 `packages/core` 已经从“单一平铺门面”进入“兼容平铺 API + 稳定子门面并存”的阶段。

这意味着：

- 外部接入体验已经明显更像 SDK
- 内部 manager 仍未直接暴露给业务侧
- 下一步重点应转向“兼容债收口”和“语义更完整的 facade”，而不是继续补零碎注释

## 下次建议从这里开始

### 推荐起点：收兼容层，明确主推用法

下次优先做这件事：

1. 在 [packages/core/src/core/CerebroEngine.ts](../../packages/core/src/core/CerebroEngine.ts) 中，把现有平铺方法明确标记为兼容层。
2. 在 README 或 playground 示例里，统一改为主推：
   - `engine.assets`
   - `engine.helpers`
   - `engine.render`
   - `engine.events`
   - `engine.camera`
3. 判断下一版是否继续保留所有平铺方法，还是开始进入“只保留少量顶层快捷方法”的收敛策略。

### 如果继续扩 facade，优先级建议

优先级从高到低：

1. `engine.scene`
   - 先做只读或最小能力门面
   - 避免直接暴露 Three.js 根场景实例
2. `engine.capabilities`
   - 先把“当前只有 WebGL”也显式建模
   - 为后续 WebGPU / fallback 留接口
3. `engine.diagnostics`
   - 保持当前快照模式
   - 可逐步补摘要字段，而不是直接暴露内部 manager

## 本轮已验证

- `pnpm --filter @cerebro3d/core run typecheck`
- `pnpm --filter playground run build`

两项均通过。
