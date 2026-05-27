# Cerebro3D-SDK Phase G XR Real-device Smoke Guide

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
