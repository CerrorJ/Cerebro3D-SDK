# 资源性能基线

本页分别记录小型真实资源的解码基线，以及自有合成大模型在本机原生 WebGPU 上的观测，用于发现加载、渲染与释放回归。两类样本的环境和计时口径不同，不能据此推导通用的生产吞吐量、最大场景规模或 FPS 承诺。

## 环境与复跑

2026-10-22 本地运行：Windows 10.0.26300 x64，Intel i5-13500（20 逻辑核），15.68 GiB 内存，Node 24.18.0，Headless Chrome 155。WebGL2 的实际驱动为 ANGLE / Microsoft Basic Render Driver / D3D11，因此本次包含软件渲染开销。使用 Vite 开发模块、64×64 画布、`preserveDrawingBuffer`；没有使用生产 bundle 的性能数值冒充发布包基准。

```powershell
node packages/core/tests/run-model-loader-browser.mjs --port 5187 --debug-port 9242
```

也可使用 `--browser "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"` 指定浏览器。运行器先打开 `about:blank`，启用 Page/Runtime 后注册加载事件，再导航到测试页面，待报告完成；退出时关闭其浏览器与服务器。默认报告为 `artifacts/release/model-loader-browser.json`，包含 SDK `sourceFingerprint`、CPU/内存/浏览器/GPU环境、原始计时、资源字节数和释放前后计数。可通过 `--output` 隔离多次运行结果。

## 单次观测

以下为 2026-10-22 07:29 UTC 的一次本地观测，毫秒保留一位小数。原始报告当时的 SDK 指纹为 `c022bf54f68f9a0a166c1e68902425b755575a45b8a7d7fb5d1abfbb7d67c1dd`。后续运行的报告绑定各自 SDK 指纹，不应沿用这次观测证明不同代码状态。

| 资源 | 字节 | 首次 URL 加载 ms | 解析/解码 ms | File 加载 ms | 渲染与像素回读 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| glTF | 544 | 38.5 | 14.2 | 3.0 | 22.8 |
| GLB | 468 | 3.4 | 0.6 | 1.6 | 7.1 |
| FBX ASCII | 853 | 6.4 | 2.6 | 2.2 | 11.7 |
| OBJ | 48 | 3.2 | 0.5 | 1.1 | 11.6 |
| STL | 128 | 3.9 | 0.5 | 0.9 | 7.1 |
| PLY | 193 | 8.8 | 1.3 | 1.0 | 11.1 |
| DAE | 1059 | 8.5 | 5.2 | 2.8 | 11.8 |
| 3MF ZIP32 | 950 | 5.1 | 2.2 | 2.2 | 4.6 |
| VTK | 635 | 2.7 | 0.4 | 1.6 | 7.6 |
| Draco glTF | 1223 | 26.3 | 23.6 | 9.5 | 11.1 |
| Meshopt glTF | 1431 | 4.0 | 1.2 | 2.2 | 7.9 |
| KTX2/Basis glTF | 2320 | 71.2 | 67.8 | 4.3 | 21.7 |

首次 URL 加载从调用公共 API 到模型 Promise 完成，包含本地 HTTP、解析/解码和缓存克隆。解析时间在实际 loader.parse 入口计时；glTF 取异步完成回调，因此也包含 Draco/Basis Worker 初始化、WASM 编译和转码等待。首个 glTF 项还承担更多运行时预热成本。File 加载从 File API 调用到完成，包含 blob 获取与第二次解析。渲染时间包含首次材质程序提交和同步 `readPixels`，不是稳定帧率；原始报告另记录不含回读的提交耗时。缓存命中克隆在本次为 0.0–0.2 ms，0.0 代表浏览器计时精度内的数值。

## 释放与硬性验收

渲染器预热后固定基线为 geometry=0、texture=1、program=0；这一个纹理由 Three.js 在首次材质渲染时延迟创建。每个 URL 模型渲染后释放两个缓存句柄，12 项均回到相同基线；model/cache/pending 条目均为 0。KTX2 在渲染时会再增加一项纹理计数，释放后恢复基线。File 模型也会实际渲染，逐项检查显式释放后恢复同一 geometry/texture 基线。

目前硬性门禁是：12 项真实几何均正确、每项像素回读可见、36 次加载成功、缓存与 GPU 计数归零至预热基线，整体页面 30 秒内完成。ZIP64 回归另有 2 秒 Worker 硬截止，3MF 归档与实际展开量限额见 [资源安全文档](asset-security-and-formats.md)。这些数值不等同于进程显存或 JS 堆精确字节数；当前没有强行触发 GC，也没有承诺浏览器进程内存立即归还给操作系统。

## 原生 WebGPU 合成大模型基线

复跑命令如下，使用独立 HTTP 端口 `5193`、CDP 端口 `9248`，不修改 SDK 源码：

```powershell
node packages/core/tests/run-large-scene-browser.mjs
```

报告为 `artifacts/release/large-scene.json`，绑定执行时的 `sourceFingerprint`，并拒绝测试期间 SDK 源码改变的结果。以下是 2026-10-22 08:10 UTC 的一次实际观测，SDK 指纹为 `2f1dd5d97a3aa096c58d66dccc42e1956a6cb47b54338564d42fbb2654e65111`。其他执行以各次报告为准。

本机为 Windows / Headless Chrome 155；浏览器默认 WebGPU adapter 探测为 Intel `gen-12lp`、`isFallbackAdapter: false`。SDK 显式请求 WebGPU，并另行验证呈现画布确实是 `GPUCanvasContext`，避免把内部 WebGL fallback 当作原生 WebGPU。adapter 探测信息单独记录，没有读取 SDK 私有 renderer 设备，也没有取得或推断具体驱动版本。

模型完全由测试构造：320×320 的索引网格，带确定性的波浪位移、自有棋盘 PNG 和单个 PBR 材质，没有外部授权或网络模型依赖。

| 输入与设置 | 本次值 |
| --- | ---: |
| GLB 字节数 | 5,720,740 |
| 顶点 / 三角面 / 索引数 | 102,400 / 203,522 / 610,566 |
| 逻辑 drawable / 材质 | 1 / 1 |
| 图像 | 1 张 64×64 PNG，409 字节 |
| 几何压缩 | 无 |
| 视口 / 像素比 / 抗锯齿 | 640×480 / 1 / 关闭 |
| 模型 SHA-256 | `daff3008327497246e31c438af1169adea3a071245f03e7712b486022e17a6b3` |

先渲染并清理一个同材质的 2×2 小网格，预热 renderer 共享分配和着色器路径。以下加载时间因此是已初始化引擎内、本地 blob GLB 的加载观测，不包含 HTTP 下载、引擎冷启动，也不能与上面的首次解码时间直接比较。

| 观测 | 本次值 |
| --- | ---: |
| 调用加载 API 到模型 Promise 完成 | 28.0 ms |
| 调用加载 API 到实际含大模型的 `afterRender` | 52.7 ms |
| 固定视口连续观测时长 | 10,063.2 ms |
| `afterRender` 帧数 | 605 |
| 帧间隔 p50 / p95 / 最大 | 16.7 / 17.1 / 19.4 ms |
| JavaScript 渲染提交耗时 p50 / p95 / 最大 | 0.6 / 1.0 / 3.1 ms |
| 真实呈现帧读回的彩色像素数 | 127,313 |

帧读回在 `afterRender` 的同一任务中发起，避免 WebGPU 呈现缓冲被合成后清空；同时要求 renderer 计数已经包含全部网格三角面。逐秒样本检查帧数持续增加，末尾也检查没有停摆。JS 提交耗时只统计 `beforeRender` 到 `afterRender`，**不是 GPU 完成时间**；未执行 GPU timestamp query，报告中的 `gpuElapsedMs` 为 `null`。约 60 帧/秒只是该次浏览器帧调度下的观测，不是性能阈值或 SDK 承诺。后台测试、系统负载和温度未作实验室隔离控制。

资源结果按 Three.js renderer 的可见计数核对：预热清理后的 geometry/texture 为 `3/3`，加载大模型后为 `4/4`，clear 后精确回到 `3/3`，loadedModelCount 回到 `0`。清理后仍渲染 5 帧再读取计数；dispose 后状态为 `disposed`、canvas 为 `0`、宿主 DOM 保留、诊断场景计数归零。没有未处理的浏览器错误。renderer 仍拥有的共享几何和纹理解释了预热基线不为零；这些计数不代表进程显存字节数，原始 `calls` 也不应解释为每帧 draw call 数。

这个场景覆盖了大顶点/三角数、索引缓冲、一个带纹理材质、固定视口出帧以及资源清理。它没有覆盖大量 drawables、许多材质、超大纹理、透明叠加、骨骼压力、移动 GPU 或更高分辨率。不能从该单例推出“任何 20 万三角场景都维持相同帧率”。

## 建议的性能告警与后续覆盖

在固定机器、相同浏览器与驱动上连续运行至少五次，分别记录首次解码和已预热路径；以各资源的中位数和 p95 建立长期基线。建议普通格式首次本地加载超过 250 ms、带 Worker/WASM 的格式超过 2000 ms、缓存克隆超过 10 ms 时先告警；同环境 p95 超过已接受基线两倍且绝对增加超过 20 ms 时复核。暂不把这些单机建议直接变成跨平台阻断阈值。

发布仍需更丰富的生产模型、骨骼压力、多材质与外部贴图、失败资源、第二 GPU / 驱动与移动设备、浏览器差异和长时间压力运行。吞吐量/FPS 必须在明确顶点数、材质/纹理规模、视口、后端与设备条件下单独测量。
