# 稳定版本设备与 RC 验收交接清单

当前先完成本机软件验收。第二物理 GPU、真实 XR、远程 CI 与 RC 观察未完成时，维持预发布状态；本清单不是通过记录。总计划见[稳定发布计划](stable-release-plan.md)，判定实现以 [check-stable-readiness.mjs](../../scripts/check-stable-readiness.mjs) 为准。

## 1. 先冻结候选包，再收集证据

- [ ] 确定最终候选版本，同步 `packages/core/package.json`、`packages/core/src/core/constants.ts` 的 `SDK_VERSION`、API 基线和发布说明；保留提交号、候选包文件名与 SHA256。不要先通过验收，再改版本号直接发布。
- [ ] 固定源码、锁文件、构建配置和候选包内容。版本、源码或依赖变化后重新构建、全量复验，并对新候选包重新完成设备验收与观察。
- [ ] 在干净 checkout 使用 Node ≥22.12、pnpm 10.23.0，执行以下命令；长测与全量任务串行，避免抢占端口和覆盖报告。

```powershell
pnpm install --frozen-lockfile
pnpm exec playwright install firefox webkit
pnpm check:release --full
pnpm check:package --webgpu --cycles 1 --soak-ms 1800000 --no-vue --port 5185 --debug-port 9241
pnpm check:stable
```

`--full` 包含软件矩阵并在最后调用稳定门禁。设备、CI 或观察证据未齐时，命令最终非零是拒绝发布；查看 `release-check.json.softwareChecksPassed` 与 `stable-readiness.json.gates[].reasons` 区分软件失败和外部缺口，不删门禁换取绿色。

Windows 验收工具使用系统 .NET Framework C# 编译器预热原生进程快照辅助程序，在启动浏览器前验证，在会话结束时清理临时产物；编译器缺失会使验收失败。进程归属按 PID 与创建时间共同核对，不能仅凭复用的进程编号查杀或判断清理成功。

Windows Physics 浏览器验收显式选择 ANGLE D3D11 WARP，并在报告中记录实际场景已有 WebGL2 上下文的 renderer；这是软件渲染验收配置，不是第二块物理 GPU 的证据。原生 WebGPU 与设备验收仍按各自真实适配器判据执行。

取得实际指纹和包校验值：

```powershell
node --input-type=module -e "import {sdkFingerprint} from './scripts/release-evidence.mjs'; console.log(await sdkFingerprint())"
Get-FileHash artifacts/release/*.tgz -Algorithm SHA256
```

所有门禁输入都须绑定同一 `sourceFingerprint`。它覆盖 SDK 源码、核心包/构建配置、根包和依赖锁配置；复杂模型还核对运行结束指纹与实际 `dist/index.js` SHA256。保留 `package-check.json` 的 `tarballSha256`、原始 `.tgz`、各报告、运行日志及浏览器版本。指纹相同不自动证明不同机器安装了同一包，仍须核对包 SHA256。

## 2. 取得第二物理 GPU 后

- [ ] 使用与本机 Intel UHD 770 不同的真实物理 GPU，在目标驱动环境运行同一候选内容。记录机器、OS、浏览器、GPU 型号、驱动版本、实际适配器信息与候选 SHA256；不能用 SwiftShader、WARP、软件适配器、同一设备的另一个浏览器替代第二物理 GPU。
- [ ] Windows 先采集设备清单，再运行真实 tarball 的原生 GPU、严格 provider、压力与清理验收：

```powershell
New-Item -ItemType Directory -Force artifacts/release/device-2
Get-CimInstance Win32_VideoController | Select-Object Name, DriverVersion, PNPDeviceID | ConvertTo-Json | Set-Content -Encoding utf8 artifacts/release/device-2/video-controllers.json
pnpm check:package --webgpu --cycles 3
pnpm -C apps/playground run smoke:ci-adjacent --strict --backend webgpu --continue-on-failure --artifact-dir smoke/artifacts/device-2-webgpu --summary-output ../../artifacts/release/device-2/strict-webgpu.json
node packages/core/tests/run-large-scene-browser.mjs
node packages/core/tests/run-lifecycle-browser.mjs --cycles 5 --output artifacts/release/device-2/lifecycle-browser.json
```

- [ ] 把本次 `consumer-webgpu.json`、`package-check.json`、`large-scene.json`、候选 `.tgz` 和日志另存到 `device-2/`，避免下一次运行覆盖。第一设备也须保留对应原始报告。
- [ ] 核对 `runs[].advanced.gpu.adapter.isFallbackAdapter === false`，实际 compute 读回 `[1,4,9,16]`，PostFX 真实像素/深度/混合结果，TSL 实际场景像素变化及材质还原；核对 GPU 验证错误、未处理异常、缓存/资源计数与卸载后的画布和宿主 DOM。多个 GPU 的机器不能仅凭 OS 清单认定浏览器用了目标卡，须对照实际 adapter 和浏览器 GPU 诊断页；信息被隐私策略隐藏时记录缺口，不猜填型号。
- [ ] 保留丢失与重建证据：上述 lifecycle runner 只做 **WebGL** 原生 `WEBGL_lose_context` 与帧错误，不能冒充 WebGPU device loss。WebGPU 另按[原生 provider 示例](../api/runtime-providers.md)在该真实适配器上保留应用持有的原生 `GPUDevice`，记录其 `device.lost` Promise，在运行中的任务/效果上执行 `device.destroy()` 故障注入，保存 loss 原因、后续调用拒绝、诊断、资源释放，再创建新 device/provider 成功运行的结果。该 device 可与引擎 renderer 的 device 不同，必须明确区分；若要声称 renderer device loss 也覆盖，须在独立浏览器验收中实际捕获并销毁 renderer 所用 device，验证 `renderContextLost`、引擎终态销毁、旧 RAF 停止和新实例恢复，不能拿 provider 设备失效替代。
- [ ] 当前没有第二 GPU 汇总器，也没有 renderer WebGPU loss 的独立 CLI 开关。汇总前补齐上述实际故障证据；未执行的项目保留阻塞。由两套原始报告汇总 `second-gpu.json`，每条 adapter 的 `driverVersion` 来自对应机器的驱动记录，每条 run 的 compute/postfx/tsl 来自实际报告，并附原始文件路径、校验值和 loss/cleanup 附件。

## 3. 取得真实 XR 设备后

遵循[真实设备指南](cerebro3d-phase-g-xr-real-device-smoke-guide.md)、[XR 渲染生命周期契约](xr-render-lifecycle-contract.md)及[原生 provider 示例](../api/runtime-providers.md)。使用 HTTPS/localhost、真实 WebXR runtime、可见浏览器和真实点击，原生场景仅用 WebGL：

```powershell
pnpm -C apps/playground run smoke:xr-hardening-browser --serve --headed --backend webgl --xr-runtime webxr --user-activation click --require-real-device-coverage --timeout-ms 120000 --output ../../artifacts/release/xr-device.report.json --summary-output ../../artifacts/release/xr-device.summary.json
```

- [ ] 记录头显/控制器型号、固件、运行时、浏览器、机器、驱动、候选包和日期。实际点击并处理权限；分别验证允许、拒绝、取消及重试，保留截图/录屏、完整报告和诊断。拒绝是应验证的错误分支，不能写成设备覆盖通过。
- [ ] 头显中实际看到 SDK 模型，转头/移动观察双目视差、遮挡和运动一致性；报告须有 `observabilitySummary.renderFrameCount > 0`、`renderedViewCount >= 2`，并保留真实画面与持续交互记录。probe 帧、inline session、模拟两个 view 或普通桌面截图都不能替代双目设备证据。
- [ ] 验证参考空间与真实控制器输入、选择/触发事件；分别操作应用退出和头显/运行时外部结束，再次进入。确认结束后恢复屏幕 RAF/视口且没有重复 stop；引擎销毁后会话、监听器、画布和旧 RAF 清理，宿主 DOM 保留。
- [ ] 验证没有有效 pose 的首帧等待、接入途中取消、结束失败；终态失败后新建引擎恢复，不能继续复用被销毁上下文。
- [ ] 当前完整 smoke 的 `immersive-vr` 路径要求 hit-test；仅支持 VR 的头显可能无法覆盖它。VR 渲染通过不能代替 AR hit-test；后者另用支持该能力的设备和 `immersive-ar` 实测。设备不支持时保留具体阻塞，禁止放宽门禁或以模拟结果补齐。

## 4. 远程 CI、RC 每日观察与 npm 权限

- [ ] 对冻结提交运行 [GitHub Actions](../../.github/workflows/release-check.yml)：Node 22/24、Firefox/WebKit 及需要的手动长测；保留该提交的 Actions run URL、任务结果和上传产物。仓库存在 workflow 或本地通过不等于远程执行成功。核对产物指纹后汇总 `remote-ci.json`。
- [ ] RC 安装固定候选 `.tgz`，每天实际验证模型加载/选择/材质、测量/标注、场景 JSON 下载、卸载重建及原生 provider 关键路径；检查错误、资源增长和已知问题。每个工作日记录实际日期时间、时区、执行人、候选 SHA256/指纹、命令、报告路径、实际结果、阻塞编号/处理状态。当天未运行就写未执行，不预填通过。
- [ ] 至少完成 **3 个不同的周一至周五的实际验证日，且观察起止跨度至少 72 小时**。例如周一上午到周三上午只有 48 小时，不满足现门禁；即使第三个工作日完成，也要满足完整跨度。按当地工作日安排，JSON 使用带时区的 ISO 8601 实际时间；当前 evaluator 用 UTC 判断周一至周五并以 `date.slice(0,10)` 去重，采集时先核对 UTC 转换，避免当地星期一凌晨变成 UTC 星期日。不得把未发生的日期、未来结束时间或休息日补成通过。
- [ ] `openBlockers` 必须对应实际问题清单，零开放发布阻塞后由复核人签名汇总 `rc-observation.json`。候选变更后重新开始对应包的观察，不挪用旧包的工作日记录。
- [ ] 在实际发布环境核对 registry、身份、scope/团队授权及目标包：

```powershell
npm config get registry
npm whoami --registry=https://registry.npmjs.org
npm access list packages --registry=https://registry.npmjs.org
npm view @cerebro3d/core name version maintainers --json --registry=https://registry.npmjs.org
npm owner ls @cerebro3d/core --registry=https://registry.npmjs.org
```

已有包核对维护者/团队写权限；首次发布还须由 scope 所有者确认组织、团队、包名和 public 发布策略。`ENEEDAUTH` 表示身份未验证，`E404` 可能是不存在或没有读取权限，两者均不能证明拥有 scope/发布权限；`npm pack` 或 dry-run 也不是授权证明。保留脱敏 preflight 记录，不能输出 token。本清单不执行登录、上传、打 tag 或创建 Release；实际发布须在最终证据通过且发布授权明确后执行。

## 5. 当前 stable gate 的准确输入约定

输入路径均相对 `artifacts/release/`，每个文件都要求顶层 `sourceFingerprint` 精确等于当前 `sdkFingerprint()`。以下列的是 evaluator 实际读取的字段/条件，不是可复制的通过样例；真实 runner 原报告还含更多细节，应全部保留。布尔条件使用严格的 `=== true/false`，字符串 `"true"`、缺字段、错误指纹不算通过。只能从真实运行结果汇总，不能手写 `ok` 或改数字冒充执行；第二 GPU、CI、RC 等汇总还须能追溯原始记录。

| 文件 | 顶层及嵌套 JSON 字段和通过条件 |
| --- | --- |
| `release-check.json` | `softwareChecksPassed === true`、`full === true`。注意最终设备门禁未齐时顶层 `ok` 可以为 false；不能因此改写软件结果。 |
| `model-loader-browser.json` | `passed === true`；`results` 数组长度 12；`resources.succeeded === 36`。 |
| `complex-assets.json` | `passed === true`；`sourceFingerprintAtFinish === sourceFingerprint`；`runtimeBundleSha256` 等于当前 `packages/core/dist/index.js` SHA256；`results` 长度 3 且每项 `passed === true`；包含 `name === 'CesiumMan'` 且 `animation.changedBoneCount >= 19`、`BoxAnimated` 且 `animation.changedNodeCount >= 2`、`Avocado` 且 `inspectorTextureCount >= 3`；`expectedFailures` 长度 3，每项 `passed === true` 且 `recoveryLoadedAndCleared === true`；`canvasCountAfterDispose === 0`。 |
| `large-scene.json` | `ok === true`；`adapterProbe.isFallbackAdapter === false`；`model.triangles >= 100000`；`firstFrame.colorfulPixels > 100`；`measurement.durationMs >= 10000`、`measurement.renderedFrames > 100`；`resources.restored === true`；`resources.afterDispose.state === 'disposed'`、`canvases === 0`、`hostDOMPreserved === true`；`runtimeErrors` 长度 0。 |
| `lifecycle-browser.json` | `ok === true`；`cycles >= 5`；`results.length === cycles`；`renderFailure.message` 非空；`runtimeErrors` 长度 0。 |
| `consumer-browser.json`、`consumer-edge.json`、`consumer-firefox.json`、`consumer-webkit.json` | 各自 `ok === true`；`runs` 长度 2，含 `entry === 'release.html'` 和 `entry === 'vue-release.html'`；Vue run 的 `framework === 'vue'`、`componentMounts >= cycles`、`componentUnmounts === componentMounts`、`pendingCreateUnmount === 'disposed'`；每个 run 的 `ok === true`、`cycles >= 20`、`runtimeErrors` 长度 0；`userAgent` 分别匹配 `/(?:Headless)?Chrome\/\d/`、`/Edg\/\d/`、`/Firefox\/\d/`、`/AppleWebKit\/.*Version\/.*Safari\//`；Chrome 报告不能含 `Edg/`，WebKit 须 `options.engine === 'webkit'`。 |
| `consumer-webgpu.json` | `ok === true`；`runs` 长度 2，两个不同 `entry`，含 `release.html` 和 `vue-release.html`，后者 `framework === 'vue'`；每个 run 的 `ok === true`、`backend === 'webgpu'`、`runtimeErrors` 长度 0、`advanced.gpu.ok === true`、`advanced.gpu.adapter.isFallbackAdapter === false`、`advanced.postfx.ok === true`、`advanced.tsl.ok === true`。 |
| `consumer-soak.json` | `ok === true`；至少一个 run 的 `ok === true`、`runtimeErrors` 长度 0、`soakMs >= 1800000`、`elapsedMs >= 1800000`；`memorySamples` 长度 ≥300，后续每项 `renderedFrameCount` 严格大于前项；`providerSamples` 长度 ≥25，每项 `physics.ok`、`gpu.ok`、`postfx.ok`、`tsl.ok` 均严格为 true。 |
| `strict-webgpu.json` | `ok === true`、`strict === true`、`failed === 0`、`passed === 6`。不能接受 expected-blocked 替代通过。 |
| `xr-device.summary.json` | `ok === true`；`realDevicePreflight.coverageStatus === 'covered'`、`runtimeKind === 'webxr-api'`、`deviceAvailability === 'available'`、`permissionGrant === 'granted'`、`renderLoop === 'covered'`。首帧真实场景/双视图条件由严格 XR runner 验证，原始 `observabilitySummary` 不得丢弃。 |
| `second-gpu.json` | `ok === true`；`adapters` 数组至少两项满足 `isFallbackAdapter === false` 且 `driverVersion` 非空，并按 `vendor/architecture/device/driverVersion` 拼接得到至少 2 个不同组合；`runs` 长度 ≥2，每项 `compute === true`、`postfx === true`、`tsl === true`。这些最低字段本身不足以证明物理差异或 loss/cleanup，仍须附第 2 节的原始证据；更换同卡驱动也不能代替本清单要求的第二物理 GPU。 |
| `remote-ci.json` | `ok === true`；`runUrl` 匹配 `^https://github\.com/CerrorJ/Cerebro3D-SDK/actions/runs/\d+$`。还须人工核对实际运行结果、提交和上传产物，URL 存在本身不证明通过。 |
| `rc-observation.json` | `ok === true`；`workDays >= 3`、`openBlockers === 0`、`reviewedBy` 非空；`startedAt`、`finishedAt` 可解析，`startedAt <= finishedAt <= 当前时间` 且差值 ≥259200000 毫秒；`dailyRecords` 长度 ≥3，每项 `ok === true`，`date` 在起止范围内且 UTC 星期为 1–5，`date.slice(0,10)` 至少 3 个不同值。每项另保留真实报告、候选版本、执行人和阻塞记录；不得只填门禁最低字段。 |

设备与观察汇总的字段层级可按下面的类型记号准备采集器；这不是实际 JSON 文件或成功结果：

```text
second-gpu.json:
  sourceFingerprint: string
  ok: boolean
  adapters: [{vendor: string, architecture: string, device: string,
              driverVersion: string, isFallbackAdapter: boolean}]
  runs: [{compute: boolean, postfx: boolean, tsl: boolean, ...原始证据引用}]

remote-ci.json:
  sourceFingerprint: string
  ok: boolean
  runUrl: string
  ...冻结提交、任务结果、产物引用

rc-observation.json:
  sourceFingerprint: string
  ok: boolean
  workDays: number
  openBlockers: number
  startedAt: ISO8601 string
  finishedAt: ISO8601 string
  reviewedBy: string
  dailyRecords: [{date: ISO8601 string, ok: boolean,
                  ...实际日期/时区/执行人/报告/阻塞记录}]
```

最后重新执行 `pnpm check:stable`，归档其生成的 `stable-readiness.json`：`ok`、`sourceFingerprint`、`checkedAt`、`passed`、`total` 及 `gates[{id,file,ok,reasons}]`。只有真实完成的输入全部通过、候选内容一致、发布身份和权限确认后，才进入正式发布操作；未齐项目在交接记录中保留负责人、缺口和下一步，不能提前勾选。
