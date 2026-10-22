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
| Manager 清理 | Compute / Physics / TSL / PostFX / XR 按实际资源登记清理；部分初始化失败、业务清理抛错、晚到结果、重复 stop/dispose 回归 | Core 测试、[Compute](compute-lifecycle-contract.md)、[Physics](physics-lifecycle-contract.md)、[PostFX](postfx-lifecycle-contract.md) |
| 原生 WebGPU | GPUDevice 直接接入；真实 compute 读回、四 pass PostFX 像素/混合/深度验证、Three TSL 场景像素与材质恢复 | `pnpm check:package --webgpu --cycles 3` |
| 框架与浏览器 | tarball 原生 TS / Vue 挂载卸载；Chrome 100 轮，Edge/Firefox/WebKit 各 20 轮；待创建组件卸载竞态 | `pnpm check:release --full` |
| 发布门禁 | 报告绑定 SDK 和依赖指纹；缺失、过期、畸形、仅 truthy 的报告均拒绝；strict provider 不接受 blocked | `pnpm check:stable:selftest`、`pnpm check:stable` |
| CI | Windows Node 22/24、Firefox/WebKit 与手动长测工作流；软件渲染配置、真实像素、进程树退出、管道关闭与阶段超时证据 | `.github/workflows/release-check.yml`；Firefox/WebKit 已通过，最新 Node 22/24 的清理超时仍阻塞完整矩阵 |

专项通过后仍须用最终代码重跑完整软件矩阵。开发中单项报告不能替代冻结代码的报告。本轮已完成 XR 场景双目渲染接线、失败资源恢复和压力基线；实际头显覆盖另列，最终软件结果记录在本文末尾。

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

| ID | 交付 | 完成判据 | 状态、依赖 / 估算 |
| --- | --- | --- | --- |
| S1 | 最终软件冻结与本机复验 | API/类型/测试、真实包、四引擎、资源、丢失上下文、原生 GPU、严格 provider 全通过且指纹一致 | 已通过本机 25 项完整软件矩阵；远程另列 C1 |
| S2 | 30 分钟原生 GPU 联动长测 | 每 5 秒采样且帧数前进；每分钟重复 Physics/Compute/PostFX/TSL；资源受限、无未恢复错误 | 已实际通过：357 次采样、29 轮 provider 联动、约 10.6 万帧 |
| H1 | 第二套物理 GPU / 驱动 | 不同真实 GPU/驱动运行相同包，Compute/PostFX/TSL、清理和设备失效检查通过 | 设备暂无；可用后约 0.5–1 人日，失败修复另算 |
| H2 | 真实 XR 头显 | native WebXR、权限、参考空间/输入、真实场景双目渲染、结束与卸载通过并保留证据 | 头显暂无；可用后约 1–2 人日，兼容修复另算 |
| C1 | 远程 CI | 同一代码版本在 GitHub Actions Node 22/24 与跨浏览器任务通过，记录 run URL | 阻塞：最新 Node 22/24 均在 Physics 业务通过后清理超时；约 0.5–1 人日定位与受控复验，未知修复另算；见下方 C1 执行计划 |
| R1 | RC 安装、观察与发布核对 | 版本一致、候选包安装回归；完整 3 个工作日逐日观察且跨度至少 72 小时，零开放发布阻塞；验证目标 registry 和 scope 发布权限 | H1/H2/C1；约 0.5–1 人日操作 + 实际观察期 |

本机软件矩阵已通过，剩余 CI 定位、外部验证与发布操作的基础工作量为 **2.5–5 人日，加设备等待和至少 3 个工作日 RC 观察（跨度至少 72 小时）**。其中 CI 的 0.5–1 人日仅为定位与受控复验预算，不是未知缺陷的修复上限；总量也不含后续发现问题的修复时间。设备暂无且 CI 未通过，无法承诺正式稳定版日期，当前保持预发布。

设备到位后 H1 与 H2 可并行验收，C1 和发布身份/scope 核验也可同期推进。R1 的最终候选版本准备先于 H1/H2，实际观察在设备与 CI 证据齐备后进行；观察跨越至少 72 小时，并保留至少 3 个不同工作日的真实记录。新发现缺陷若改变 SDK 或依赖，回到 S1/S2/C1 复验，并重新观察该候选内容。

### C1：下一步软件阻塞处理

1. 固定失败提交、Windows runner 镜像、Node/Chrome 版本和渲染参数，先复现 Physics 单项；对照 Node 22/24，避免同时更换多个变量。
2. 在同一条运行时间线上采集页面报告生成、CDP 返回、报告写盘开始/结束、CDP 关闭、身份请求和原生快照的实际时刻；结合事先启动的低频系统采样区分 CPU/内存/调度、磁盘或管道阻塞。采样只涉及自有进程，不能靠猜测认定 RAF、杀毒软件或 Node 是根因。
3. 根据证据实现最小修复，保留业务 10 项、同实例身份、真实退出/管道关闭和全部 POST 身份无 live/unknown 的判据。不得延长超时、吞掉清理错误或换旧报告获取绿色。
4. 同一修复提交先连续完成至少 3 次定向 Physics 验收，再完成远程 Node 22/24、Firefox/WebKit 全矩阵，下载并核对产物提交、SDK 指纹和官方 SHA256；全部通过后才能批准 CI 门禁。

优先完成 C1；设备暂无不阻碍软件定位。第一阶段预算 0.5–1 人日，交付根因证据与修复/复验结果；若仍不能定位，则交付带系统采样的最小复现和新的估算，不承诺这段预算内一定修复。此前无变更重跑和一次 WARP 单变量实验已失败，不继续用盲目重跑代替定位。

设备可用后的执行命令、证据字段和发布权限核验见[设备与 RC 交接清单](stable-release-handoff.md)。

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

本机完整软件矩阵 25 项均通过，`release-check.json.softwareChecksPassed === true`；Core 48 个测试文件、557 项测试通过，Node 22.23.3 另用实际二进制复跑类型、测试和 API 检查全部通过；公开 API 基线为 445。依赖审计没有已知漏洞。新增的清理回归覆盖真实子孙进程、创建时间身份、原生终止回执、畸形输出、PID 复用、CDP 归属与临时目录边界；原生快照在浏览器启动前编译预热，PRE 后请求经 PID 与实例校验的浏览器正常退出，再核对实际退出、管道关闭和 POST 全部身份。报告在尝试全部清理后才写入，清理失败不能留下通过记录。

所有最终报告绑定 SDK 指纹 `be913d4c99e5021cc04943890dc12bbad77bb3e43198af0eb84a6cedeee98c05`。实际 tarball SHA256 为 `44db7b5fe9b236b2b248a415b8e2d34a8b61491dc63bd1fa24e2b4680d8323a1`，包含编译产物、声明、README 和许可证，独立安装、严格类型检查及生产构建均通过。

原生 TS / Vue 的 Chrome 各 100 轮，Edge / Firefox / WebKit 各 20 轮，原生 WebGPU 各 3 轮通过。12 类加载/解码资源共 36 次真实加载通过；3 个官方复杂模型及 3 类失败恢复通过；原生 context loss、203,522 三角形压力场景及 6 项 strict WebGPU provider 工作流通过。

30 分钟长测于 2026-10-22 08:58:56–09:28:58 UTC 实际运行完成。单入口耗时 1,800,833 毫秒，357 次资源/帧数采样、29 轮 Physics/Compute/PostFX/TSL 联动，无未处理浏览器异常；末次采样累计 105,992 帧。首末几何数量均为 4、纹理数量均为 2、模型/测量各 1。早先随源码修复取消的计时没有计入本次结果。

远程 Firefox / WebKit 任务已通过并下载核对报告指纹。Firefox 原环境报告 `AllowWebgl2:false`；显式 ANGLE/WARP 软件配置可实际读回红色像素并完成 TS/Vue 各 20 轮，不能计为第二物理 GPU。Node 22 在此前 `a785d28` 的运行通过；同提交 Node 24 的初次执行与一次隔离重跑均在 Physics 业务 10 项通过后，出现身份接口和原生 PRE 快照超时。之后 Windows Physics 明确使用 ANGLE D3D11 WARP，实际场景已确认 WARP，但 [提交 `5febff1` 的远程实验](https://github.com/CerrorJ/Cerebro3D-SDK/actions/runs/39786274090) 中 Node 22/24 均在业务 10 项通过后清理失败：Node 22 身份验证通过，随后 PRE 约 65.6 秒超时；Node 24 身份连接约 9 秒超时，随后 PRE 约 67.2 秒超时。WARP 没有解决此阻塞，不作为已修复结论。四份产物均核对实际运行提交、官方 ZIP SHA256 和报告指纹；`remote-ci.json.ok === false`，没有用局部业务通过替代 CI 通过。全部失败日志与原报告保留，根因尚未确定。

当前稳定门禁为 **12/16**，剩余为远程 CI、真实 XR、第二物理 GPU 和 RC 观察。本机软件验收完成不代表完整远程软件验收已完成。候选分支为 `stabilize/full-release-20261022`；未合并主分支、未创建正式版本 tag、未发布 npm，也未完成 RC 观察。
