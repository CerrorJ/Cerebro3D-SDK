# Physics 生命周期契约

本页描述当前 alpha 稳定化分支的资源行为，不表示所有物理后端或设备已经完成稳定认证。

## 建立与回滚

每次 world 启动使用独立的资源归属记录。后端 acquire、body coordinate、provider createWorld / createBody 都登记对应逆操作；部分建立后抛错也会尝试 release、decoordinate、destroyWorld / disposeBody。自定义逆操作必须能处理未完全初始化或已经不存在的对象。

清理按建立顺序逆序执行：先释放 provider body 和 world，再解除 body coordination，最后释放后端 claim。一个逆操作抛错后仍尝试其余操作，清理错误进入诊断，启动原始错误仍向调用者保留。相同归属记录的逆操作不会因为并发停止或销毁而重复执行。

## 停止、步进与销毁

`stopWorld()` 在调用时立即关闭该 world 的 runtime，包含停止钩子尚未结束的时间。停止中不能发起新 step；已开始的 provider step 晚到时，其结果不再写回场景对象、world step 计数或停止后的状态。重叠 step 和非有限的 delta 会被拒绝。

并发停止调用共享一次停止过程。`dispose()` 会等待已经在进行的停止清理，避免重复执行 stop 或 provider 逆操作；单个 world 的停止或清理失败不会跳过其他 world 以及最终注册表的清理。

管理器销毁是终止操作。销毁后不能注册新的 backend、world 或 body，也不能重新启动或步进 world。销毁完成后注册项和 claim 清空；消费者需要创建新的引擎实例。

## 等待中的外部初始化

后端 acquire、body coordinate、provider world/body 创建可能返回第三方 Promise。SDK 无法通用地强制中断这些 Promise，也不能在其执行中途安全释放它们仍依赖的资源。

若销毁发生在这些操作等待期间，runtime 立即失效，管理器清空注册和 claim；尚未结束的初始化仍由其原有归属记录持有。操作随后成功或失败时，该记录继续逆序回滚，禁止继续启动、发出 world-started 成功事件或把晚到结果重新登记为 active。晚到清理异常写入诊断。

因此，`dispose()` 完成不等于第三方初始化一定已经结束。自定义钩子应实现自己的取消或超时机制；外部 Promise 永不结束时，SDK 不能承诺释放它内部的未知资源。用户的 start、stop、step 及清理回调中的 JavaScript 也不能被强制终止，回调应尽快结束并遵守 runtime 已失效的事实。

## 验证边界

`physics-lifecycle.test.ts` 检查部分分配失败回滚、多个逆操作抛错后的继续释放、四种 pending 初始化晚到、并发 stop/dispose、停止钩子等待中拒绝陈旧 step 写回，以及同一 turn 的 stop/step 次序。`physics-manager.test.ts` 继续覆盖正常 world、body、资源绑定和 provider 行为。

这些确定性回归使用受控 provider 验证 SDK 的归属和状态规则；真实 Rapier 执行、长期运行和复杂场景证据由发布验证单独记录。
