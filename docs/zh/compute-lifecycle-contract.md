# Compute 任务与资源清理契约

本页记录当前 alpha 稳定化分支的实现。它不代表真实 GPU 驱动矩阵已经通过。

## 任务结束与清理失败

每次 `runTask()` 使用独立的资源归属记录。正常结束、任务失败或管理器销毁都会按 runtime view → provider resource → runtime decoordinate → 外部 resource release 的次序尝试清理；一个清理钩子抛错后仍继续其他资源和后续阶段。

资源的 `acquire`、任务的 `coordinate`、provider 的 `createResource` / `createRuntimeView` 在开始调用时就登记回滚义务。即使钩子在部分分配后拒绝，仍尝试相应的 `release` / `decoordinate` / `destroyResource` / `disposeRuntimeView`。自定义清理钩子因此必须能处理未完全建立或已经释放的对象，不应要求创建一定成功。单次记录中的清理义务取出后只执行一次，失败不会导致相同副作用反复调用。

若运行本身失败，返回 `CerebroError` 保留原始原因；次要清理错误保存在 `payload.context.cleanupErrors`。只有清理失败时，也会拒绝任务并报告相关错误。任务不会因清理抛错永远保留 `running` 状态或资源 claim。

## 销毁中的任务

低层 `ComputeManager.dispose()` 返回 `Promise<void>`，并且是终止操作。调用后注册资源或任务返回 `false`，`runTask()` 拒绝；管理器快照中的注册项、运行计数和 claim 立即清空。消费者通过引擎门面使用时，由 `engine.dispose()` 等待该阶段。

已经运行的 `runTask()` 会因销毁尽快拒绝，错误的 `payload.context.cancelled` 为 `true`。应用应处理这个 Promise。SDK 不等待用户 `run` 或自定义 dispatch 回调中可能永远不结束的 Promise，已建立的 provider 资源会被撤销；这些回调随后完成或拒绝都不会再次运行任务，也不会重新注册资源。回调在销毁后继续执行的 JavaScript 无法被 SDK 强制中断，不得继续使用已撤销的 SDK 资源。

### 外部初始化不能通用强制取消

若销毁时正在等待资源 `acquire`、`coordinate`、provider 创建资源或 runtime view 的 Promise，立即释放其依赖可能与正在进行的初始化冲突。此时 SDK 会：

1. 立即取消对外任务结果，禁止后续 dispatch 和任务回调。
2. 记录 `computeCleanupDeferred` 诊断事件，保留这次初始化的清理归属。
3. 不等待不可强制取消的外部初始化 Promise，而让管理器销毁完成。
4. 初始化随后完成或拒绝时，继续回滚该任务的部分结果及已获得的依赖；晚到清理失败记录在诊断中。

SDK 无法保证永不结束的第三方初始化已经释放它内部的未知资源。自定义异步钩子应提供自己的取消或超时机制，并在失效后结束；只有其 Promise 结束后，SDK 才能安全完成对应的晚到回滚。这是显式的边界，不是“网络请求或 GPU 初始化已被强制中断”的保证。

应用传入的 `GPUDevice` 由应用所有。不要在仍有依赖该设备的外部初始化时假设全部底层工作已结束；应先协调这些钩子的取消或结束，再销毁设备。普通顺序流程先等待任务结束，再销毁引擎和设备即可。

## 已有确定性回归

`packages/core/tests/compute-lifecycle.test.ts` 覆盖多阶段清理抛错、主异常保留、外部 run/dispatch 等待中销毁、四类待初始化晚到与部分分配失败、微任务先后次序、晚到回滚异常诊断及多个活动任务的清理。`compute-manager.test.ts` 同时验证正常结果、资源冲突、原生设备方法接收者、GPU scope 配对和 workgroup 边界。
