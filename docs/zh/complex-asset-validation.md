# 官方复杂 GLB 资源验收

在原有 12 资源格式/压缩矩阵之外，补充三个 Khronos 官方样本，通过公开包入口 `CerebroEngine` 验证真实几何、嵌入纹理、骨骼/变换动画、选中、场景导出及清理。SDK 源码没有被测试页面临时改写，也没有给官方样本节点临时命名。

## 来源、许可与干净环境复跑

资源固定到 KhronosGroup/glTF-Sample-Assets 提交 `15cd02d304e54cb42a4db4eefe719f76190f4b68`。仓库只提交 `packages/core/tests/fixtures/complex-assets/manifest.json` 和测试/下载脚本，manifest 包含准确下载 URL、字节数、SHA256 与许可名称。所有第三方二进制、原始 README、许可全文均下载到被 gitignore 排除的 `artifacts/release/complex-assets-cache/`，不进入源码分发或 npm 包。

| 样本 | GLB 字节 | 许可及归属 | 验证规模 |
| --- | ---: | --- | --- |
| [CesiumMan](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/15cd02d304e54cb42a4db4eefe719f76190f4b68/Models/CesiumMan/README.md) | 438,044 | Cesium，CC-BY-4.0；另保留 Cesium 标志声明 | 1 个 SkinnedMesh、19 根骨骼、4,672 三角形、1 个嵌入纹理 |
| [BoxAnimated](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/15cd02d304e54cb42a4db4eefe719f76190f4b68/Models/BoxAnimated/README.md) | 11,944 | Cesium，CC-BY-4.0 | 2 个 Mesh、254 三角形、平移与延迟旋转两个动画通道 |
| [Avocado](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/15cd02d304e54cb42a4db4eefe719f76190f4b68/Models/Avocado/README.md) | 8,110,040 | Microsoft / Public，CC0-1.0 | 682 三角形、normal/position/tangent/uv、3 个 PBR 嵌入纹理通道 |

```powershell
pnpm --filter @cerebro3d/core build
node packages/core/tests/run-complex-assets-browser.mjs
```

运行器缺缓存时自动从官方固定提交下载，并验证每个文件的大小与 SHA256；已有有效缓存时不访问外网。下载失败或校验不一致会写明具体 URL/原因，以 `environmentBlocked` 标记并失败退出，不能作为验收通过。曾在全新空缓存执行自举，9/9 文件下载与校验成功。默认使用本机 Chrome，服务器/CDP 端口为 5191/9246。

## 真实浏览器证据

报告为 `artifacts/release/complex-assets.json`；截图为 `artifacts/release/complex-assets-screenshots/`。报告记录开始与结束的 SDK `sourceFingerprint`，两者不同即失败；另记录被实际导入的 `dist/index.js` SHA256、资源 manifest 与浏览器 UA。

已观察到三个官方样本全部通过。CesiumMan 动画连续约 40 个真实渲染帧推进，19 根骨骼的实际局部变换全部变化；BoxAnimated 采样约 1.8 秒、约 109 帧，平移与在 1.25 秒后开始的旋转目标均实际变化。比较仅限加载模型自身子树，避免把 Gizmo/辅助对象变化误当成模型动画。

Avocado 检查实际 `MeshStandardMaterial`、3 个纹理、渲染三角形和 GPU 纹理计数。为了截图可读，使用公开 transform 门面对这个厘米尺度模型做均匀放大与居中；原文件几何与纹理数据保持原样。截图前清除选择高亮，以显示原始 PBR 外观。

各模型 `assets.clear()` 后均恢复该引擎预热基线 geometry=2、texture=1，缓存/待加载条目、动画注册/活动 action、已加载模型和场景内纹理全部为 0。基线中的辅助几何与渲染器内部纹理由引擎持有；最终 `dispose()` 后宿主中的 canvas 数量为 0。这些是资源计数证据，不等同于操作系统显存字节回收承诺。

## 失败与恢复

同一运行器还验证三个独立失败场景，每项设置 5 秒截止，并在失败后加载正常 GLB、渲染和清理成功：

| 场景 | 实际结构化错误 |
| --- | --- |
| 本地服务器不存在的 GLB（404） | `C3D-ASSET-001`，资源加载失败 |
| 畸形 GLB 字节 | `C3D-ASSET-002`，解析失败 |
| 有效 Draco glTF 配置不存在的解码器目录 | `C3D-ASSET-001`，解码资源加载失败 |

三个失败请求均没有残留已加载模型、缓存句柄或 pending 项。`failedModelEntryCount=1` 是保留的失败历史，不是活动资源泄漏。恶意 ZIP/DEFLATE 回归另见 [资源安全与格式边界](asset-security-and-formats.md)。

## 通过真实样本关闭的缺陷

原先选中 Mesh 时只能查找该节点自己的动画注册，导致无名 glTF 场景根上的动画不可由选中门面播放；现在解析最近已注册的祖先，并保持暂停、继续、序列、停止及相邻/随机切换对同一根对象操作。

原先缓存模型克隆复用针对源节点 UUID 的动画 track，BoxAnimated 会出现 action 时间前进但模型不动；现在仅为需要 UUID 重映射的 clip 创建独立 track，并绑定各克隆的新节点 UUID。自有 `animated-unnamed.gltf` 单测验证两个克隆的轨道与实际位移彼此独立。

原先 SkinnedMesh 的骨骼纹理不属于 material map，清理几何/材质时遗漏它；现在对 Skeleton 去重调用 `dispose()`，真实 CesiumMan 渲染后清理不再遗留额外纹理。

这些样本补充了代表性动画/PBR 流程，但最大 GLB 的体积主要来自纹理，不能代替百万三角形、多角色、多模型并发或多硬件性能验收。浏览器、WebGPU 和长时间运行仍分别依据其他发布报告判断。
