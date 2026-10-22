# 全量稳定版本：进展、差距与发布计划

更新：2026-10-22。起点提交：`8af3640`。当前包版本：`1.0.0-alpha.0`。

## 已确认的目标

按用户要求推进全部现有能力，包括 WebGPU、Compute、TSL、PostFX、Physics、XR 和全部加载格式；可独立的开发与验收并行执行。用户已确认暂无其他设备，本轮先完成现有 Windows / Intel UHD 770 环境上的软件验收。

**尚未批准发布正式稳定版。** 软件检查、物理设备验证、远程 CI 和 RC 观察分别记录，任何未完成项都不会由 mock、预期阻塞或旧代码报告替代。最终判断以 `pnpm check:stable` 生成的 `artifacts/release/stable-readiness.json` 为准。

初次评估的 26–43 人日是本轮实施前对全量路径的粗估，已被下面的完成记录和剩余任务替代，不能继续当作当前还差的工作量。初次提出的缩小范围路径不作为本次执行目标。

## 已落地的工程与修复

| 工作包 | 完成内容 | 验收入口 |
| --- | --- | --- |
| 分发与外部接入 | 编译后的 ESM 和声明、prepack、包内 README/ISC 许可证；独立项目安装真实 tarball，严格声明检查与生产构建 | `pnpm check:package` |
| API / schema | 根入口公开类型与声明基线；场景 schema 独立版本、深快照隔离、循环数据和危险键处理；兼容政策 | `pnpm check:api`、[契约](../api/compatibility-contract.md) |
| 依赖 | Vite 正式版、相关依赖更新与限范围 override；全量依赖审计 | `pnpm audit --audit-level moderate` |
| 加载与归档 | 12 类真实资源，URL/缓存克隆/File 共 36 次加载；受限 ZIP32/DEFLATE 预检进入实际 3MF loader | `pnpm check:models`、[安全与格式](asset-security-and-formats.md) |
| 复杂模型 | 官方固定 commit / SHA256 的骨骼、无名节点动画与 PBR 贴图；修复克隆 UUID 动画绑定、动画所属根查找及 skeleton 纹理释放 | `node packages/core/tests/run-complex-assets-browser.mjs` |
| 引擎生命周期 | 并发销毁、异步加载晚到、宿主 DOM 所有权、重复挂载、初始化失败回收；真实 context loss 与 RAF 异常转终止销毁 | `pnpm check:lifecycle`、[生命周期](lifecycle-reliability.md) |
| Manager 清理 | Compute / Physics / XR 按实际资源登记清理；部分初始化失败、业务清理抛错、晚到结果、重复 stop/dispose 回归 | Core 测试、[Compute](compute-lifecycle-contract.md)、[Physics](physics-lifecycle-contract.md) |
| 原生 WebGPU | GPUDevice 直接接入；真实 compute 读回、四 pass PostFX 像素/混合/深度验证、Three TSL 场景像素与材质恢复 | `pnpm check:package --webgpu --cycles 3` |
| 框架与浏览器 | tarball 原生 TS / Vue 挂载卸载；Chrome 100 轮，Edge/Firefox/WebKit 各 20 轮；待创建组件卸载竞态 | `pnpm check:release --full` |
| 发布门禁 | 报告绑定 SDK 和依赖指纹；缺失、过期、畸形、仅 truthy 的报告均拒绝；strict provider 不接受 blocked | `pnpm check:stable:selftest`、`pnpm check:stable` |
| CI | Windows Node 22/24、Firefox/WebKit 与手动长测工作流定义 | `.github/workflows/release-check.yml`；尚需远程执行 |

专项通过后仍须用最终代码重跑完整软件矩阵。开发中单项报告不能替代冻结代码的报告。XR 场景双目渲染接线、失败资源用例、压力基线与最终长测在本轮继续收尾，最终结果记录在本文末尾。

## 支持范围与证据边界

- 基础门禁覆盖真实几何、选择、材质、测量、标注/覆盖层、JSON 导出与卸载。独立 UI 操作见 [浏览器验收](independent-browser-acceptance.md)。
- 本机 WebGPU 为 Intel UHD 770 / 驱动 `32.0.101.7085`，要求 `isFallbackAdapter=false`。部分 WebGL 故障注入使用软件渲染，报告明确记录，不能充作第二块物理 GPU。
- Playwright WebKit 是浏览器引擎验证，不等于 macOS / iOS Safari 真机认证。目前不作移动设备或 Safari 真机的稳定承诺。
- XR 的真实场景渲染以 WebGL 后端为目标。当前 Three WebGPU 后端不支持 XR，必须明确拒绝，不能静默只完成 session 探测。
- TSL 使用 Three NodeMaterial 工厂，`nodes` 为检查元数据，不承诺 JSON 图编译器。PostFX 多 pass 证明指定目标上的执行，不承诺自动对主场景做所有后处理。见 [provider 示例](../api/runtime-providers.md)。
- 场景 JSON 是检查快照，不包含几何缓冲、贴图像素与回调，没有无损导入承诺。
- 小模型、复杂模型与合成压力场景分别记录性能；单次观测不推导任意生产模型的 FPS、最大规模或吞吐量承诺。见 [性能基线](performance-baseline.md)。

## 还差多少

以下工作量以最终软件矩阵和长测通过、没有新增阻塞缺陷为前提；设备取得之前无法承诺全量稳定版日期。

| ID | 剩余交付 | 完成判据 | 依赖 / 估算 |
| --- | --- | --- | --- |
| S1 | 最终软件冻结与复验 | API/类型/测试、真实包、四引擎、资源、丢失上下文、原生 GPU、严格 provider 全通过且指纹一致 | 本轮推进；新缺陷先修复重跑 |
| S2 | 30 分钟原生 GPU 联动长测 | 每 5 秒采样且帧数前进；每分钟重复 Physics/Compute/PostFX/TSL；资源受限、无未恢复错误 | S1；实际连续 30 分钟，不能沿用旧代码计时 |
| H1 | 第二套物理 GPU / 驱动 | 不同真实 GPU/驱动运行相同包，Compute/PostFX/TSL、清理和设备失效检查通过 | 设备暂无；可用后约 0.5–1 人日，失败修复另算 |
| H2 | 真实 XR 头显 | native WebXR、权限、参考空间/输入、真实场景双目渲染、结束与卸载通过并保留证据 | 头显暂无；可用后约 1–2 人日，兼容修复另算 |
| C1 | 远程 CI | 同一代码版本在 GitHub Actions Node 22/24 与跨浏览器任务通过，记录 run URL | 软件冻结后约 0.5 人日；本地通过不等于远程执行 |
| R1 | RC 安装、观察与发布核对 | 版本一致、候选包安装回归；至少 3 个工作日逐日观察，零开放发布阻塞；验证目标 registry 和 scope 发布权限 | H1/H2/C1；约 0.5–1 人日操作 + 实际观察期 |

软件验收通过后，外部验证与发布操作预计还需 **2.5–4.5 人日，加设备等待和至少 3 个工作日 RC 观察**。这不是承诺日期，也不含未来新发现缺陷的修复时间。没有第二 GPU 或头显时保持预发布。

发布操作前置条件另有实际缺口：本机对 `https://registry.npmjs.org` 执行 `npm whoami` 返回 `ENEEDAUTH`，尚未登录。最初 TLS 建连失败，复用本机已启用代理并以进程级 npm 配置路由后，审计与 registry 查询已连通；未改全局配置。未登录查询目标包返回 `E404`（不存在或没有读取权限），不能据此确认 scope 所有权或发布授权。记录在 `artifacts/release/publish-preflight.json`。本轮未登录、未上传；后续需在实际发布环境核验账号及 scope 权限。这属于发布操作前置条件，不把它混作软件测试失败。

必须先确定最终候选版本、同步 `SDK_VERSION` 与 API 基线，再采集该版本的设备、CI 和 RC 证据。观察包和最终发布包须为同一内容；不能先通过门禁、再改版本号直接上传。版本、源码或依赖改变会使指纹失配，须重新验收并按新候选包完成观察。本轮 alpha 包的通过记录不会自动批准将来的 `1.0.0` 包。

## 复跑与产物

要求 Node ≥22.12、pnpm 10.23.0。首次使用 Playwright 引擎先安装：

```powershell
pnpm install --frozen-lockfile
pnpm exec playwright install firefox webkit
pnpm check:release --full
pnpm check:package --webgpu --cycles 1 --soak-ms 1800000 --no-vue --port 5185 --debug-port 9241
pnpm check:stable
```

`check:release --full` 先执行完整软件矩阵，再判断稳定就绪。软件通过而设备/CI/观察证据缺失时，最终退出非零表示拒绝发布；同时查看 `softwareChecksPassed` 和逐项原因，不能允许缺失以获取绿色。

默认 `smoke:ci-adjacent` 用于 alpha 环境诊断，可包含 expected-blocked。严格 provider 使用 `--strict --backend webgpu`，不接受 blocked。XR 真机操作依 [真实设备指南](cerebro3d-phase-g-xr-real-device-smoke-guide.md) 与 provider 文档执行。

本地产物均在忽略的 `artifacts/release/`：

| 产物 | 内容 |
| --- | --- |
| `release-check.json` / `stable-readiness.json` | 软件逐步结果、稳定门禁与缺失/过期原因、最终 SDK 指纹 |
| `package-check.json` / `.tgz` | 外部安装过的候选包与 SHA256 |
| `consumer-{browser,edge,firefox,webkit,webgpu}.json` | 原生 TS / Vue 与实际浏览器证据 |
| `consumer-soak.json` | 30 分钟联动与资源/帧数采样 |
| `model-loader-browser.json` / `complex-assets.json` / `large-scene.json` | 格式、骨骼/变换/PBR、压力场景与回收 |
| `lifecycle-browser.json` / `strict-webgpu.json` / `xr-device.*.json` | 实际 context loss、严格 provider 与 XR 覆盖 |

这些是本地候选产物，不表示已上传 npm、创建 tag/GitHub Release 或完成 RC 观察。源码或依赖变化后，旧指纹报告不能批准新版本。

## 本轮最终复验记录

最终复验正在进行。冻结代码并完成实际运行后再填写结果，不预先标记完成。
