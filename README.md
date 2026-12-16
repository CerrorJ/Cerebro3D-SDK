<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/brand/cerebro3d-sdk-lockup-on-dark.svg">
    <img src="./docs/assets/brand/cerebro3d-sdk-lockup.svg" alt="Cerebro3D SDK" width="400">
  </picture>
</p>

<p align="center"><strong>面向业务团队的 Web 3D SDK：一个入口，加载、浏览、测量、标注 3D 模型。</strong></p>

<p align="center">简体中文 | <a href="./README.en.md">English</a></p>

---

## Cerebro3D SDK 是什么

Cerebro3D SDK 是基于 Three.js 的浏览器端 3D 能力底座。它把场景、渲染、相机、交互、资源加载等底层细节收进一个统一入口 `CerebroEngine`，让不熟悉 Three.js 的业务开发者也能用几行代码在页面里放上一个可交互的 3D 视图，并在需要时逐步用上更高级的渲染能力。

## 核心特点

- **一个入口，稳定 API**：所有能力都通过 `CerebroEngine` 上的门面访问，例如 `engine.assets`、`engine.camera`、`engine.selection`、`engine.measurements`。内部实现可以演进，业务代码无需跟着改。
- **开箱即用**：加载模型后自动调光、自动聚焦，内置轨道控制、网格与坐标轴辅助。
- **WebGL / WebGPU 双后端**：按策略选择渲染后端，不支持时自动降级，并提供能力矩阵供查询。
- **业务工具齐全**：点击即选中并高亮、材质与纹理替换、距离测量、世界/对象标注、覆盖层、Gizmo 变换、动画播放与序列。
- **可观测、可诊断**：统一错误码（`CerebroError`）、类型化事件、诊断快照和性能统计，问题可以定位而不是靠猜。
- **生命周期安全**：`dispose()` 完整回收渲染资源，只移除自己创建的画布，保留宿主 DOM；适配组件挂载、卸载与路由切换。
- **框架无关**：发布为 ESM + TypeScript 声明，可直接用于原生 TypeScript，也可在 Vue 等框架中使用。

## 快速上手

在 SDK 仓库根目录使用 Node.js 22.12+ 和 pnpm 10.23.0 打包，再将生成的 `packages/core/cerebro3d-core-1.0.0.tgz` 复制到应用目录。

```sh
pnpm install --frozen-lockfile
pnpm -C packages/core pack
```

在应用目录运行 `pnpm add ./cerebro3d-core-1.0.0.tgz`，然后将模型放在应用可以通过 `/models/factory.glb` 访问的位置。

```ts
import { CerebroEngine } from '@cerebro3d/core'

const container = document.querySelector<HTMLElement>('#viewer')!
const engine = await CerebroEngine.create(container, {
  renderer: { backend: 'auto' },
})

// 加载模型：自动调光、自动聚焦
await engine.assets.loadModelFromURL('/models/factory.glb')

// 点击部件即自动选中并高亮；监听选择变化做业务联动
engine.events.on('selectionChanged', (selection) => {
  console.log('选中部件：', selection?.name)
})

// 业务工具：测量两点距离，添加一个世界坐标标注
engine.measurements.measureDistanceBetweenPoints([0, 0, 0], [2, 0, 0])
engine.annotations.addWorldLabel('进料口', [0, 1.5, 0])
```

容器需要有明确的宽高。只从包根 `@cerebro3d/core` 导入。组件卸载或路由切换时，调用并等待 `engine.dispose()`。

## 能力一览

| 分类 | 能力 |
| --- | --- |
| 场景与资源 | 模型加载（URL / 本地文件）、资源缓存、场景树摘要、场景 JSON 快照导出 |
| 相机与交互 | 轨道控制、悬停/点击/双击拾取、选择、高亮、Gizmo 变换 |
| 视觉表现 | 灯光与环境、材质与纹理、阴影、后处理、动画与动画序列 |
| 业务工具 | 距离测量、世界/对象标注、覆盖层、检查器 |
| 诊断与性能 | 错误码、事件总线、诊断快照、性能统计、调试面板 |
| 高级能力（预览） | WebGPU Compute、TSL 节点材质、WebGPU 后处理、物理、WebXR |

## 支持的模型格式

`glTF` / `GLB`、`FBX`、`OBJ`、`STL`、`PLY`、`DAE`、`3MF`、`VTK`。

glTF 支持 Draco 压缩，并可选配 KTX2 纹理与 Meshopt 解码（解码器文件由应用自行托管）。

## 运行环境

- 现代桌面浏览器：Chrome、Edge、Firefox，以及基于 WebKit 的 Safari。
- 默认使用 WebGL；WebGPU 在浏览器与显卡支持时可用。
- 需要浏览器 DOM，不支持服务端渲染。

## 当前版本

`1.0.0`：正式封版版本，提供稳定的根入口 `CerebroEngine` API 与场景 JSON 快照契约。WebGPU、Compute、TSL、物理与 WebXR 等高级能力依赖浏览器与硬件运行时支持；物理 XR 头显、多卡原生 WebGPU 与 Apple 真机 Safari 兼容性边界详见 [RELEASE_NOTES.md](./RELEASE_NOTES.md)。

## 了解更多

- [接入与迁移指南](./docs/zh/stable-migration-guide.md)
- [公开 API / schema 兼容契约](./docs/api/compatibility-contract.md)
- [原生 GPU / TSL / XR 接入示例](./docs/api/runtime-providers.md)
- [完整文档导航](./docs/zh/README.md)

## 许可证

[MIT](./LICENSE)
