# WebGPU PostFX 生命周期与失败清理

`WebGPUPostFXManager` 对每次启用保留独立账本，记录 pipeline acquire、provider create/acquire、后处理协调和 effect enable 的逆操作。注册逆操作先于调用初始化 hook；初始化 hook 即使只完成部分工作便抛错，对应清理仍会尝试。因此自定义 `release`、`releasePipeline`、`disposePipeline`、`disable` 必须容忍部分初始化后的清理。

`disableEffect()` 同步关闭当前启用周期，再异步执行清理。同一 effect 的并发 disable 共用一个 Promise；清理完成前禁止再次启用或注销。清理按 disable、provider release、provider dispose、后处理恢复、pipeline release 顺序进行；单个 hook 抛错不会阻断其他资源或后续阶段。资源所有权只消费一次，失败后也不会因再次 disable/dispose 重复释放。

启用的原始错误保留为 `CerebroError` 的原始 cause；后续清理错误附在 `payload.context.cleanupErrors`。单独 disable/dispose 的清理错误通过拒绝的 Promise 和 diagnostics 报告。后处理恢复失败意味着外部状态可能未恢复，调用者需要处理错误；账本释放不代表失败的用户 hook 已成功释放其外部资源。

`dispose()` 同步进入终态，立即清空公开注册、绑定与所有权状态，之后拒绝启用，注册返回 `false`。并发与重复 dispose 共用一个 Promise；某个 effect 清理失败仍继续处理其他 effect。尚未完成的 enable 调用会以 `context.cancelled: true` 拒绝，其晚到结果不会重新启用、提交新的 provider 操作或恢复注册。

销毁不能强制中断任意 JavaScript Promise。pending 的单个 pipeline acquire/create/acquire 保留该 pipeline 的必要依赖，已确认取得的其他 pipeline 立即尽力清理；pending effect enable/apply 可以使用全部绑定，因此保留其依赖集合直至 hook settle。晚到 resolve 或 reject 都由原账本继续回滚，不重复清理已经消费的资源；晚到清理错误进入 diagnostics。`dispose()` 不等待这些未完成的外部初始化 Promise，但会等待本次可执行的清理 hook；若清理 hook 本身永久 pending，其清理也无法被强制完成。公开数量归零不能作为外部 pending 工作及其依赖已释放的证明。

以上是所有权和错误处理契约，不是跨设备稳定性保证。真实 GPU provider 的设备、shader、提交与呈现边界见 [能力兼容契约](../api/compatibility-contract.md)；发布验收仍需与当前源码指纹对应的真实浏览器证据。
