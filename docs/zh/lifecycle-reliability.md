# 生命周期可靠性与验证

本页记录 2026-10-22 稳定化推进中实际实现的生命周期行为和验证边界。

## 运行与销毁约定

- 生命周期状态包含 `initializing`、`running`、`disposing`、`disposed`。`dispose()` 调用时立即进入 `disposing` 并停止 RAF；运行接口立即拒绝，诊断仍可读取。
- 并发 `dispose()` 等待同一次清理。一个模块清理失败后仍继续清理其他模块，错误通过 `CerebroError` 报告。完成后可重新使用该容器。
- 同一容器在初始化、运行或销毁中不能挂载第二个引擎。重复挂载返回 `C3D-CORE-005`，避免两条渲染循环和 DOM 归属冲突。
- 引擎只移除自己拥有的 canvas；正常销毁和初始化失败均保留宿主原有的 DOM。
- 没有 `register` / `init` / `start` 钩子的模块仍参与销毁。这修复了模型加载器、缓存、场景及其他运行时资源管理器曾被遗漏的情况。

## 异步模型与重入

`clearModels()` 会使调用前开始的模型加载失效，即使当时场景为空。旧加载完成后释放对象及缓存引用，不会重新加入场景；加载 Promise 正常结束。该行为不承诺中断已经开始的网络传输或解码。

销毁开始后的晚到模型同样释放。模型接入中发生异常时回滚已获得的资源。`sceneGraphChanged` 或清理事件中的同步重入不会使同一模型重复释放，也不会把已清理的对象注册回动画系统。

单个 geometry、material 或 texture 的 `dispose` 监听器异常时，其余资源仍尽力清理，模型仍从场景移除。资源节点先取快照，避免监听器修改 children 时跳过后续节点；重复引用的资源在一次清理中只处理一次。共享缓存资源的所有权规则保持不变。

## 上下文与设备丢失

WebGL `webglcontextlost` 或 WebGPU `onDeviceLost` 会记录诊断并触发公开事件：

```ts
engine.events.on('renderContextLost', ({ backend, message }) => {
  // 引擎此时已经开始销毁；等待 dispose() 完成后重新 create。
})
```

运行中的引擎自动进入销毁，应用需要创建新实例；不会声称自动恢复已有资源。初始化期间丢失渲染资源会导致 `create()` 拒绝并清理半初始化模块。正常销毁 WebGL 时先移除自己的丢失监听器，再释放 renderer、主动丢弃 context 并移除 canvas，避免把主动释放记录为故障。

真实帧渲染抛出异常时，渲染循环先记录原始故障、停止 RAF，再触发 `renderLoopFailed: { message: string }` 并自动销毁引擎。首帧在启动阶段失败时 `create()` 会拒绝，避免返回状态为 `running` 的停摆引擎。

WebGPU 初始化中的并发请求共享一次初始化。销毁会立即移除待初始化的 canvas，并使晚到结果失效；Three.js 没有为此提供通用的初始化取消接口，因此底层初始化结束后才做最终 renderer 释放。

## 已执行的验证

- `pnpm --filter @cerebro3d/core typecheck` 通过。
- 完整 Core 单测运行通过；本轮生命周期专项覆盖并发销毁、空场景清理与晚到加载、失败回滚、清理事件重入、同容器初始化竞争、资源 dispose 异常与节点变更、RAF 取消后的陈旧回调、WebGL 丢失事件及 WebGPU 异步初始化失效。
- `engine-kernel.test.ts` 执行了 100 轮丢失事件 → 销毁 → 同容器重新挂载，检查所有权释放、宿主 DOM 保留及清理次数。这是有替身模块的确定性回归，不代表 100 次硬件 GPU 重置。
- `node packages/core/tests/run-lifecycle-browser.mjs` 执行独立真实浏览器回归：5 轮 `WEBGL_lose_context` → 自动销毁 → 同容器重建并出帧，再在原生 `gl.clear` 边界注入一次异常，验证实际 RAF 故障进入自动销毁。报告位于 `artifacts/release/lifecycle-browser.json`，绑定 SDK 源码指纹。本机 Chrome 155 使用 ANGLE Microsoft Basic Render Driver，未发生未处理的浏览器错误；这是软件渲染上下文事件回归，不能代表独立显卡驱动崩溃。

真实浏览器的外部安装包循环及长时间运行证据由发布检查单独记录。上述单测不能证明独立 GPU 驱动、设备睡眠恢复、移动设备内存压力、XR 会话中断或跨浏览器的真实设备丢失行为；这些仍需要相应硬件矩阵执行，不能由模拟事件替代。
