# XR 场景渲染与结束契约

本轮完成的是软件接线和生命周期验收。真实头显、跟踪、输入控制器、权限交互与实际双目画面仍需设备验收。测试中的两个视图不能作为头显覆盖证明。

原生 XR 场景渲染只接受 WebGL 后端，在请求会话权限前拒绝 WebGPU。桥接通过真实 Three.js `renderer.xr.setSession(session)` 创建投影目标，由 `renderer.render(scene, camera)` 使用 Three 的视图相机渲染 SDK 场景。屏幕空间后处理在 XR 中绕过，并记录降级。会话探测计数与实际有 viewer pose 的渲染计数分别记录。

桥接等待第一个有效视图帧最多 5 秒。这个边界从桥接开始计算，不包含用户允许权限之前的等待。没有有效 pose 的帧不会计为首帧成功。停止会话与外部会话结束共用一次清理，原生结束后先让 Three 恢复渲染目标与像素比例，再恢复引擎屏幕帧循环。销毁引擎会使原先的帧循环租约失效，晚到回调不能恢复旧引擎。

Three 0.183.2 在异步建立 WebGL 兼容性或参考空间期间结束会话，可能先运行尚未建立动画上下文的结束处理。SDK 内部的 `attachThreeXRSession` 保留真实原生 session 身份，仅在 Three 同步注册监听器时暂时包装该实例的方法；注册结束立即还原属性描述符。未完成接入时的结束处理推迟到接入 Promise 结束，清理异常传入诊断和终态销毁流程，不改变接入的原始错误。防护随 SDK 构建分发，无须消费项目应用 pnpm 补丁或 postinstall。

原生接入始终不结束、接入期间取消、部分接入清理失败，或原生清理没有发送结束事件时，引擎会终止当前渲染上下文。应用需重建引擎；SDK 不会把仍可能接触旧 XR 资源的渲染器重新用于屏幕绘制。停止钩子或某一步清理抛错时，后续清理仍会尝试执行。

可复验命令：

```powershell
pnpm --filter @cerebro3d/core exec vitest run tests/xr-manager.test.ts tests/xr-runtime-lifecycle.test.ts tests/xr-scene-render-bridge.test.ts tests/render-loop-manager.test.ts tests/three-xr-session-contract.test.ts
```

2026-10-22 本机独立复跑 5 个文件、53 项通过。`three-xr-session-contract.test.ts` 直接加载安装的未修改 Three.js `WebXRManager`，验证原生身份、真实 Three 相机视图列表、正常结束恢复、两处原生异步等待期间的结束与失败、监听器移除和实例方法还原；原生 API 表面与 WebGL 渲染器表面由测试提供，未使用实际设备或驱动输出。
