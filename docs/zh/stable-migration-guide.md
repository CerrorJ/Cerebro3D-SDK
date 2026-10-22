# 外部消费者迁移指南

本文适用于当前 alpha 稳定化分支，说明已经实现的接入约定；它不是稳定版发布公告。版本和未完成的发布条件以[稳定发布计划](stable-release-plan.md)及机器验收报告为准。

## 包入口与构建

外部应用安装打包后的 `@cerebro3d/core`，只从包根导入：

```ts
import { CerebroEngine, CerebroError, type EngineOptions } from '@cerebro3d/core'
```

根入口指向编译后的 `dist/index.js` 和 `dist/index.d.ts`。旧代码中 `@cerebro3d/core/src/...`、工作区 TypeScript 源码路径，以及内部 `EngineKernel` / manager 的直接导入需要移除；未导出的子路径会被包的 `exports` 阻止。运行时产物为 ESM，消费者应使用支持 ESM 的构建工具或 `import`，不要依赖 CommonJS `require()`。

包根导出的 provider 工厂和类型按[公开 API 契约](../api/compatibility-contract.md)管理。业务代码使用 `engine.assets`、`engine.scene`、`engine.events` 等公开门面；不要通过私有字段取得 manager。

仓库内开发时，Playground 消费编译产物：

```powershell
pnpm install --frozen-lockfile
pnpm build:core
pnpm dev
```

`pnpm dev` 启动前会构建 Core；修改 Core 源码后需要再次执行 `pnpm build:core`，再刷新消费者。只改 Playground 页面时继续使用其开发服务器即可。发布前用 `pnpm check:package --browser` 验证独立临时消费者，不能仅以工作区页面能启动作为包可用的依据。

## 实例归属、清理与故障

同一容器在引擎 `initializing`、`running` 或 `disposing` 期间由该引擎独占。第二次 `create()` 返回 `C3D-CORE-005`；重新挂载前必须等待旧实例的 `dispose()` 完成。

`dispose()` 调用后立即进入 `disposing` 并停止渲染。除诊断和清理等允许的操作外，运行接口会拒绝；并发销毁调用等待同一次清理。引擎仅移除自己拥有的 canvas，保留宿主原有 DOM。即使部分清理失败，也会继续清理其他模块，最终进入 `disposed` 并释放容器归属；调用者仍应处理返回的异常。

`assets.clear()` 同时使此前开始的异步模型加载失效，包含空场景中的待加载请求。旧结果晚到时释放资源，不再加入场景；过期结果的加载 Promise 正常结束。这不等于已经中断网络传输或底层解码。销毁开始后的晚到结果遵循同样规则。

两种渲染故障都会自动启动销毁，应用需要新建实例：

| 事件 | 载荷 | 处理方式 |
| --- | --- | --- |
| `renderContextLost` | `{ backend: 'webgl' \| 'webgpu', message: string }` | 显示故障状态，等待销毁后重建 |
| `renderLoopFailed` | `{ message: string }` | 查看保留的原始诊断，修正原因后重建 |

事件发生时实例已经开始销毁；不要在回调中直接对同一容器调用 `create()`。初始化首帧失败或初始化期间丢失设备时，`create()` 本身会拒绝。SDK 不承诺自动恢复已有模型、选择、材质或 provider 状态，应用应保存自己的业务状态并在重建后重新应用。

## 原生 TypeScript：处理挂载期间被取消的实例

以下包装器适用于单个视图的一次挂载。`dispose()` 在创建仍未完成时也能调用；若需要重新构建，先等待旧包装器销毁，再创建新的包装器。

```ts
import { CerebroEngine, CerebroError } from '@cerebro3d/core'

function report(error: unknown) {
  if (error instanceof CerebroError) {
    console.error(error.payload.code, error.payload.message, error.payload.cause)
  } else {
    console.error(error)
  }
}

export function mountViewer(host: HTMLElement, showFailure: (message: string) => void) {
  let cancelled = false
  let engine: CerebroEngine | null = null
  let disposal: Promise<void> | null = null
  const ready = CerebroEngine.create(host, { renderer: { backend: 'webgl' } })
    .then(async (created) => {
      if (cancelled) {
        await created.dispose()
        return null
      }
      engine = created
      created.events.on('renderContextLost', ({ message }) => showFailure(message))
      created.events.on('renderLoopFailed', ({ message }) => showFailure(message))
      return created
    })

  return {
    ready,
    dispose(): Promise<void> {
      if (disposal) return disposal
      cancelled = true
      disposal = (async () => {
        // Initialization failure is reported by the caller of ready; it does
        // not leave an instance for this wrapper to destroy.
        await ready.catch(() => null)
        const owned = engine
        engine = null
        await owned?.dispose()
      })()
      return disposal
    },
  }
}

const host = document.querySelector<HTMLElement>('#viewer')!
let viewer = mountViewer(host, (message) => { console.error(message) })
void viewer.ready.then(async (engine) => {
  if (engine) await engine.assets.loadModelFromURL('/models/example.glb')
}).catch(report)

async function rebuildViewer() {
  try {
    await viewer.dispose()
    viewer = mountViewer(host, (message) => { console.error(message) })
    await viewer.ready
  } catch (error) {
    report(error)
  }
}
// 视图退出时：void viewer.dispose().catch(report)
```

实际应用应串行处理重建按钮，避免多个 `rebuildViewer()` 同时执行。容器应有明确的宽高；宿主布局变化时调用 `engine.render.resize()`。

## Vue：卸载时创建或加载尚未完成

组件卸载后不能再把晚到实例留在页面外运行，也不能更新已卸载组件的状态。下面同时处理创建中的卸载和已经开始加载模型时的卸载：

```vue
<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { CerebroEngine, CerebroError } from '@cerebro3d/core'

const host = ref<HTMLDivElement | null>(null)
const failure = ref('')
let unmounted = false
let engine: CerebroEngine | null = null

function report(error: unknown) {
  if (unmounted) return
  failure.value = error instanceof CerebroError
    ? `${error.payload.code}: ${error.payload.message}`
    : String(error)
}

onMounted(() => {
  const container = host.value
  if (!container) return
  void (async () => {
    const created = await CerebroEngine.create(container, {
      renderer: { backend: 'webgl' },
    })
    if (unmounted) {
      await created.dispose()
      return
    }
    engine = created
    const showFailure = ({ message }: { message: string }) => {
      if (!unmounted) failure.value = message
    }
    created.events.on('renderContextLost', showFailure)
    created.events.on('renderLoopFailed', showFailure)
    await created.assets.loadModelFromURL('/models/example.glb')
    if (unmounted || created.state !== 'running') return
    created.render.resize()
  })().catch(report)
})

onBeforeUnmount(() => {
  unmounted = true
  const owned = engine
  engine = null
  void owned?.dispose().catch(console.error)
  // If create() is still pending, its continuation above owns disposal.
})
</script>

<template>
  <p v-if="failure" role="alert">{{ failure }}</p>
  <div ref="host" style="width: 100%; height: 480px" />
</template>
```

同一 DOM 容器需要在组件外立即复用时，应由外部协调器等待旧实例异步清理；Vue 的卸载钩子不会替应用等待返回的 Promise。

## 缓存与快照

URL 模型缓存按内部记录的源对象身份释放引用。`userData.__cerebroModelCacheUrl` 不是业务 API，也不能用于接管或释放另一模型的缓存。不要通过修改这个字段或持有旧 clone 来控制新请求的资源归属。

`engine.scene.serialize()` 返回独立的 JSON 场景快照，包含单独的 `schemaVersion: 1`；该版本与 `sdkVersion` 无关。修改快照不会回写运行中的场景，修改场景需要调用公开门面。快照只保存所声明的 JSON 信息，不能作为几何体、GPU 资源或函数对象的完整备份；当前没有与该快照对应的通用场景恢复导入接口。

## 3MF 和解码资源

3MF 在进入 Three.js 解压前检查 ZIP 目录与实际 DEFLATE 输出。当前限制为压缩包不超过 64 MiB、声明及实际展开总量不超过 256 MiB、最多 4096 个 entry；拒绝 ZIP64、加密、多磁盘、非法结构及不支持的压缩方法。符合预算的较大模型仍可能占用主线程时间，这些限额不是所有不可信 3D 内容的通用沙箱。

大包需要离线转换为受支持格式或减少资源；不要在业务代码中绕过守卫。Draco、KTX2 和 Meshopt 模型还需要正确配置 `dracoPath`、`ktx2TranscoderPath`、`meshoptDecoder`，并在部署位置提供对应资源。加载成功一次并不能证明所有扩展和外部纹理资源都部署完整。

## 原生 WebGPU provider

显式请求 `renderer.backend: 'webgpu'` 时，浏览器必须提供可用的 WebGPU。业务可以直接向 `createWebGPUComputeProvider` 和 `createWebGPUPostFXProvider` 传入原生 `GPUDevice`，无需把它伪装成其他对象类型。计算任务同时受正 uint32 范围和设备的 `maxComputeWorkgroupsPerDimension` 限制。

```ts
import { CerebroEngine, createWebGPUComputeProvider } from '@cerebro3d/core'

const host = document.querySelector<HTMLElement>('#viewer')!
const adapter = await navigator.gpu?.requestAdapter()
if (!adapter) throw new Error('WebGPU adapter unavailable')
const device = await adapter.requestDevice()
let engine: CerebroEngine | null = null
try {
  engine = await CerebroEngine.create(host, { renderer: { backend: 'webgpu' } })
  const provider = createWebGPUComputeProvider({
    device, autoDispatch: true, awaitSubmittedWorkDone: true,
    errorScope: 'validation', awaitErrorScope: true,
  })
  engine.compute.registerResource({ id: 'values', kind: 'storage-buffer', size: 16 })
  engine.compute.registerTask({
    id: 'fill-values', provider,
    resourceBindings: [{ resourceId: 'values', alias: 'data', access: 'read-write' }],
    runtimeBindings: [{ id: 'values-view', kind: 'buffer-range', resourceAlias: 'data', byteLength: 16 }],
    dispatch: {
      shaderCode: '@group(0) @binding(0) var<storage, read_write> data: array<u32>; @compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id: vec3<u32>) { data[id.x] = id.x + 1u; }',
      workgroups: [4, 1, 1], bindings: [{ binding: 0, runtimeBindingId: 'values-view' }],
    },
    run() {},
  })
  await engine.compute.runTask('fill-values')
} finally {
  try { await engine?.dispose() }
  finally { device.destroy() }
}
```

SDK 管理 provider 创建的任务资源；传入的 `GPUDevice` 仍由业务持有并在任务全部结束后销毁。示例中的设备与渲染器设备可以不同，不应直接跨设备交换 GPU 资源。有关真实 Three TSL 材质工厂和原生 WebGPU 互操作，以[公开兼容性契约](../api/compatibility-contract.md)的对应章节为准；基础 provider 合约通过不代表任意 NodeMaterial 在所有后端可用。

异步任务销毁和不可强制取消的外部初始化需要遵循[Compute 生命周期契约](compute-lifecycle-contract.md)：已建立资源可以撤销，仍在等待的 acquire/create 则保留晚到回滚义务，不能把 `dispose()` 完成理解为所有第三方 Promise 已经结束。

目前本机浏览器、实际 GPU 读回、软件适配器、无设备阻塞和真实硬件测试分别记录。软件适配器的通过结果不能代表独立显卡驱动、第二 GPU 组合、移动设备或真实 XR 头显的稳定证明。故障处理与本机生命周期证据见[生命周期可靠性与验证](lifecycle-reliability.md)。
