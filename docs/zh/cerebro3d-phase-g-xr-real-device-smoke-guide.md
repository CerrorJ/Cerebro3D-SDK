# Cerebro3D-SDK Phase G XR Real-device Smoke Guide

## 当前 SDK 原生渲染接线与验收边界

真实 WebXR 路径必须选择 `--backend webgl`。SDK 将原生 XRSession 交给
Three `renderer.xr.setSession`，由其创建 XRProjectionLayer 或 XRWebGLLayer，
再通过 XR animation loop 使用 SDK 场景及每只眼睛的相机渲染。屏幕后处理在
XR 中跳过并留下诊断；native session end 后恢复普通 RAF 和视口。
当前 Three 的原生 WebGPU 后端不支持该 XR 路径，SDK 会在请求权限前明确拒绝。

严格入口（连接设备、使用 headed 浏览器并允许权限）：

```powershell
pnpm -C apps/playground run smoke:xr-hardening-browser --serve --headed --backend webgl --xr-runtime webxr --user-activation click --require-real-device-coverage --timeout-ms 120000
```

覆盖判据包括真实 WebXR runtime、点击授权、设备可用、SDK 场景首帧
`observabilitySummary.renderFrameCount > 0` 与 `renderedViewCount >= 2`。
单独的 `renderLoopProbeCount` 或 provider 模拟帧不会通过双目渲染判据。
这两个场景指标只描述首帧，不是持续会话计数或长测。真机验收仍需持续转头、
观察两眼场景/遮挡与运动一致性，主动退出并再次进入，最后销毁引擎并确认
设备会话、画布和普通 RAF 都正确清理。首帧等待上限为五秒；未完成的 Three
原生 setup 取消或 teardown 失败会终止引擎，需要新建实例。

当前完整 smoke 使用 `immersive-vr` 并要求 hit-test。部分 VR 头显不提供 AR
hit-test；该设备可验证 VR 场景渲染，但不能据此宣称 AR hit-test 已覆盖。
AR hit-test 必须另用支持该功能的设备和 `immersive-ar` 会话验证。缺少这些
设备时完整 XR 门禁保留未覆盖，不能用 inline session 或模拟的两个 view 替代。
Three 的原生 setSession 无取消接口；SDK 分发包隔离 setup 等待期间的 Three
end 回调并捕获清理异常，消费者不需要修改本地 Three。软件回归覆盖该竞态，
仍不能替代物理头显、原生 projection layer 与设备相关行为的验证。

## 1. 目的

本文档定义 G5 XR hardening 的真机 / 设备 smoke 执行口径。

G5 当前有两类路径：

- 默认自动化路径：验证 provider-backed XR hardening contract，适合本地与 CI-adjacent。
- 真机覆盖路径：显式要求真实 WebXR runtime、用户手势、权限 / 设备可用性与 device render-loop 覆盖。

默认路径不能证明 headset permission、device availability 或设备 render-loop。真机路径必须通过显式 gate，避免把“可尝试真机”误判为“已经覆盖真机”。

## 2. 前置条件

真机 / 设备 smoke 需要满足：

- 浏览器支持 WebXR API。
- 页面运行在 secure context。
- 有可用 XR 设备或浏览器可连接的 XR runtime。
- 浏览器允许 WebXR permission prompt。
- runner 使用真实用户激活路径：`--user-activation click`。
- runner 使用真实 WebXR runtime：`--xr-runtime webxr`。

本地 headless Chrome / Edge 通常只能证明 WebXR API 与部分 session 启动链路，不应被视为真机通过环境。

## 3. 命令入口

默认 provider-backed smoke：

```powershell
pnpm --filter playground run smoke:xr-hardening-browser:serve
```

显式 WebXR runtime opt-in：

```powershell
pnpm --filter playground run smoke:xr-hardening-browser:webxr
```

显式 WebXR click activation：

```powershell
pnpm --filter playground run smoke:xr-hardening-browser:webxr-click
```

严格真机 coverage gate：

```powershell
pnpm --filter playground run smoke:xr-hardening-browser:real-device-coverage
```

`real-device-coverage` 是真机 / 设备验证入口，不进入默认 CI-adjacent。

## 4. 结果判定

默认 provider-backed smoke 通过时，通常会看到：

- `hardeningReady=true`
- `requestedXRRuntime=provider-smoke`
- `realDevicePreflight.coverageStatus=not-covered`
- `realDevicePreflight.blockingSignal=provider-smoke-runtime`

这表示自动化 contract 通过，但真实设备权限、设备可用性和 device render-loop 未覆盖。

WebXR evaluate 路径在无用户手势时通常 expected-blocked：

- `requestedXRRuntime=webxr`
- `requestedUserActivation=evaluate`
- `realDevicePreflight.sessionStartSignal=user-activation-blocked`
- `realDevicePreflight.blockingSignal=user-activation`

WebXR click 路径在 headless / 无设备环境中可能 expected-blocked：

- `requestedXRRuntime=webxr`
- `requestedUserActivation=click`
- `realDevicePreflight.sessionStartSignal=session-created-before-feature-block`
- `realDevicePreflight.blockingSignal=hit-test-feature`

这表示 runner 已经越过 user activation，浏览器进入 WebXR session / runtime binding 链路，但当前 runtime 不支持所需 hit-test feature 或缺少真实设备能力。

严格 coverage gate 只有在以下条件都满足时才应通过：

- `requestedXRRuntime=webxr`
- `requestedUserActivation=click`
- `realDevicePreflight.readyToAttempt=true`
- `realDevicePreflight.coverageStatus=covered`
- `realDevicePreflight.permissionGrant=granted`
- `realDevicePreflight.deviceAvailability=available`
- `realDevicePreflight.renderLoop` 不再是 `not-covered`

## 5. 预期失败

在普通本地 headless 环境中，以下命令预期失败：

```powershell
pnpm --filter playground run smoke:xr-hardening-browser:real-device-coverage
```

预期 reasons 可能包含：

- `real-device-coverage-incomplete`
- `headset-device-availability`
- `permission-grant`
- `device-render-loop`
- `blocking-signal:user-activation`
- `blocking-signal:hit-test-feature`
- `session-start:user-activation-blocked`
- `session-start:session-created-before-feature-block`

这些失败代表当前环境未完成真机覆盖，不代表默认 G5 automation contract 回归。

## 6. Artifact 建议

真机执行时建议同时保存 full output 与 summary output：

```powershell
pnpm --filter playground run smoke:xr-hardening-browser:real-device-coverage -- --output smoke/artifacts/xr-real-device.full.json --summary-output smoke/artifacts/xr-real-device.summary.json
```

保留 artifact 时重点检查：

- `url`
- `requestedXRRuntime`
- `requestedUserActivation`
- `status`
- `counts`
- `observabilitySummary.runtimeKind`
- `realDevicePreflight.coverageStatus`
- `realDevicePreflight.sessionStartSignal`
- `realDevicePreflight.blockingSignal`
- `reasons`

## 7. 边界约束

- browser bridge 只返回 report / evaluation / summary 数据。
- 不暴露原生 `XRSession`、`XRReferenceSpace`、`XRHitTestSource`。
- provider runtime object 只允许留在 provider 内部。
- 真机 coverage gate 是显式开启项，不改变默认 CI-adjacent 判定。
- expected-blocked 仍是无设备 / 无权限 / 无 feature 环境下的有效结果。
