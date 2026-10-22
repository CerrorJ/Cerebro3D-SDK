# 资源格式验证与 3MF 安全边界

本轮使用实际文件字节验证了全部九种模型格式：glTF、GLB、FBX、OBJ、STL、PLY、DAE、3MF、VTK；另覆盖 Draco、Meshopt、KTX2/Basis 三类压缩资源。测试模型和再生成脚本见 `packages/core/tests/fixtures/`，测试过程中不访问远端模型或解码服务。

浏览器矩阵为每份资源执行两次 URL 加载和一次 File/blob 加载，共 36 次请求，检查真实几何、包围盒、缓存克隆、引用释放，并使用 WebGL 像素回读确认三角形实际可见。KTX2 还检查经 Basis/WASM 转码后压缩纹理的 mip 数据。当前 Chromium 的 12 项均通过，每项有 378 个有效渲染像素，36 次请求全部成功。完整证据由运行器写入 `artifacts/release/model-loader-browser.json`。

```powershell
pnpm --filter @cerebro3d/core exec vitest run tests/asset-cache-manager.test.ts tests/model-loader-manager.test.ts tests/model-loader-resources.test.ts tests/model-loader-deflate.test.ts
node packages/core/tests/run-model-loader-browser.mjs
```

## 3MF 归档防护

部分 Three.js 版本内嵌的 fflate 0.8.2 在读取畸形 ZIP64 额外字段时存在无界搜索；[上游 0.8.3 发布说明](https://github.com/101arrowz/fflate/releases/tag/v0.8.3)记录了相应修正。仅修改 pnpm override 无法替换 Three.js 自带的源码副本，也不能保护 SDK 消费者解析到的其他 Three.js 版本。

SDK 现在通过自有 `SafeThreeMFLoader` 在 Three.js `parse()` 前验证同一份 ArrayBuffer。此路径同时适用于 URL 和本地文件，校验器作为核心构建的一部分分发，无须修改消费者的 node_modules。

当前支持的 3MF 归档范围是单磁盘 ZIP32，条目采用 stored 或 DEFLATE 压缩。固定上限是 64 MiB 归档、256 MiB 总展开量、4096 个条目。ZIP64（含其 sentinel 和额外字段）、加密归档、越界或不一致目录、重复条目名均会作为解析错误拒绝。大型 ZIP64 模型应在可信工具中拆分或转换后导入；当前不承诺 ZIP64 支持。

展开量检查同时校验实际 DEFLATE 输出：有界扫描器读取 stored/fixed/dynamic 块与 Huffman 符号，只累计真实 literal/match 长度，不分配展开数据；实际长度超过声明时立即拒绝。这样即使攻击者把实际 16 MiB 输出在目录和本地头部都伪报为 1 字节，也不会进入 Three.js 解压路径。回归包含三类块格式、100 组与原生 zlib 的字节数据对照、伪报输出 ZIP 炸弹，以及具有 2 秒硬截止并可终止的独立 Worker ZIP64 测试。

这些限额约束归档与压缩处理。大型合法模型仍可能在几何构建、XML 解析或 GPU 上传阶段耗时，当前并未为任意模型解析提供可强制终止的 Worker 隔离或通用 CPU 时限。

## 已关闭的缓存竞态

`clear()` 后同一 URL 的新请求不再被旧 Promise 的成功或失败回调删除，也不会被旧请求覆盖其失败状态。`release(kind, url, expectedValue?)` 新增可选源对象身份检查；模型管理器通过 WeakMap 记录克隆所属的源对象，使旧克隆的释放不会减少新一代同 URL 资源的引用数。

## 仍需发布矩阵覆盖的范围

这些小型真实文件覆盖格式解析与解码器接线，不替代大模型、蒙皮动画、外部贴图路径、多零件 3MF、复杂 FBX 或长期压力测试。当前本页记录 Chromium 的本机验证；Firefox、WebKit、移动设备与 WebGPU/XR 的覆盖应依据对应发布报告分别判定。生产应用仍需自行托管配置的 Draco/Basis 静态资源，测试中使用的本地 Three.js 资源路径仅属于测试服务器。
