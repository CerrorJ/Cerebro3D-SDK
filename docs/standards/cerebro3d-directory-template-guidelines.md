# Cerebro3D-SDK 目录结构规范与文件模板规范

## 1. 文档目的

本文档用于统一 `Cerebro3D-SDK` 的目录分层方式、文件放置规则与常用文件模板，降低新模块创建成本，避免多人协作下目录结构和代码骨架失控。

本文档关注的是“文件应该放在哪里、应该长什么样”，与以下文档配套使用：

- [../cerebro3d-task-plan.md](../cerebro3d-task-plan.md)
- [cerebro3d-sdk-development-guidelines.md](./cerebro3d-sdk-development-guidelines.md)
- [cerebro3d-coding-standards.md](./cerebro3d-coding-standards.md)
- [cerebro3d-error-diagnostics-guidelines.md](./cerebro3d-error-diagnostics-guidelines.md)

## 2. 适用范围

默认适用于以下内容：

- `packages/core/src`
- 后续新增的 SDK 主包
- 插件包
- 公共模块
- 示例工程中的标准化 SDK 接入代码

## 3. 总体原则

- 目录按领域职责分层，不按个人习惯分层
- 文件按单一职责组织，不做“大杂烩文件”
- 同类型模块使用统一骨架，降低理解与 review 成本
- 公共类型、事件、错误、配置应就近收敛，不散落在多个文件中
- 目录结构必须服务长期演进，而不是只服务当前一次开发

## 4. 推荐目录结构

推荐长期收敛到如下结构：

```text
packages/core/src/
  index.ts
  core/
    CerebroEngine.ts
    EngineKernel.ts
    EngineContext.ts
    types.ts
  config/
    ConfigManager.ts
    defaults.ts
    types.ts
  events/
    TypedEventBus.ts
    event-map.ts
    event-types.ts
  lifecycle/
    LifecycleManager.ts
    types.ts
  capabilities/
    CapabilityManager.ts
    capability-types.ts
  render/
    RenderBackendManager.ts
    RenderLoopManager.ts
    ViewportManager.ts
    interfaces.ts
    types.ts
    backends/
      webgl/
        WebGLBackend.ts
      webgpu/
        WebGPUBackend.ts
  scene/
    SceneManager.ts
    ObjectManager.ts
    TransformManager.ts
    BoundsManager.ts
    types.ts
  camera/
    CameraManager.ts
    CameraFitManager.ts
    types.ts
  controls/
    ControlsManager.ts
    InputManager.ts
    types.ts
  assets/
    ModelLoaderManager.ts
    AssetCacheManager.ts
    LoaderRegistry.ts
    types.ts
  materials/
    MaterialManager.ts
    types.ts
  textures/
    TextureManager.ts
    types.ts
  environment/
    EnvironmentManager.ts
    types.ts
  interaction/
    InteractionManager.ts
    SelectionManager.ts
    HighlightManager.ts
    types.ts
  diagnostics/
    DiagnosticsManager.ts
    Logger.ts
    error-codes.ts
    types.ts
  plugins/
    PluginManager.ts
    types.ts
  shared/
    constants/
    helpers/
    guards/
    math/
```

## 5. 目录职责规范

### 5.1 `core`

用于放置引擎门面、内核、上下文、全局类型。

放这里的内容通常具备以下特征：

- 是 SDK 统一入口的一部分
- 负责组织整体模块
- 负责生命周期协调或上下文传递

### 5.2 `config`

用于放置配置模型、默认值、配置合并逻辑。

禁止：

- 在其他模块中长期散落重复默认值
- 让配置结构定义同时分散在多个目录

### 5.3 `events`

用于放置类型化事件系统与事件映射。

要求：

- 事件名集中维护
- 事件 payload 类型集中维护
- 公共事件总线逻辑集中维护

### 5.4 领域目录

如 `render`、`scene`、`camera`、`assets`、`interaction`、`diagnostics`。

要求：

- 每个目录只承载一个明确领域
- 领域内的管理器、类型、接口优先就近放置
- 跨领域共享的工具放到 `shared`，不要复制粘贴

### 5.5 `shared`

仅存放真正跨领域稳定复用的工具。

不建议把以下内容塞进 `shared`：

- 只在一个模块里使用的临时函数
- 尚未抽象稳定的业务逻辑
- 与具体管理器强耦合的工具

## 6. 文件放置规则

### 6.1 `index.ts`

用于对外导出稳定 API。

要求：

- 只导出稳定、可承诺的公共能力
- 不把内部目录结构直接暴露为公共 API
- 不在 `index.ts` 中堆积复杂实现逻辑

### 6.2 `types.ts`

用于收敛当前领域的公共类型。

适合放入：

- 对外或跨文件共享的类型别名
- 接口定义
- 联合类型
- 领域内公共枚举

不适合放入：

- 只在单文件使用的局部类型
- 复杂运行时逻辑

### 6.3 `constants` 或 `defaults`

用于存放固定常量和默认配置。

要求：

- 只放稳定值
- 不混入业务逻辑
- 命名体现含义与作用域

### 6.4 `types.ts` 与 `interfaces.ts` 的取舍

推荐规则：

- 领域公共类型以 `types.ts` 为主
- 当某目录下主要承载抽象接口且语义明确时，可使用 `interfaces.ts`
- 同一目录内不要无原则同时出现多个零散类型文件

## 7. 新增模块时的目录决策规则

新增一个模块前，先回答以下问题：

1. 它属于哪个领域目录
2. 它是否需要独立生命周期
3. 它是否需要独立类型文件
4. 它是否应该成为稳定公共 API
5. 它是核心内建能力，还是 feature/plugin

如果以上问题无法回答清楚，不建议直接开始落代码。

## 8. 文件模板规范

以下模板用于快速建立一致的代码骨架，可按实际需要裁剪。

### 8.1 Manager 模板

适用于具备状态、依赖和生命周期的核心模块。

```ts
import type { EngineContext } from '../core/EngineContext'
import type { ManagerLifecycle } from '../lifecycle/types'

export interface ExampleManagerOptions {
  enabled?: boolean
}

export class ExampleManager implements ManagerLifecycle {
  private readonly context: EngineContext
  private readonly options: ExampleManagerOptions
  private isInitialized = false

  constructor(context: EngineContext, options: ExampleManagerOptions = {}) {
    this.context = context
    this.options = options
  }

  public init(): void {
    if (this.isInitialized) return

    this.isInitialized = true
  }

  public dispose(): void {
    if (!this.isInitialized) return

    this.isInitialized = false
  }
}
```

### 8.2 Feature 模板

适用于可启用、可禁用、可灰度的增强能力。

```ts
import type { EngineContext } from '../core/EngineContext'

export interface ExampleFeatureOptions {
  enabled?: boolean
}

export class ExampleFeature {
  private readonly context: EngineContext
  private readonly options: ExampleFeatureOptions

  constructor(context: EngineContext, options: ExampleFeatureOptions = {}) {
    this.context = context
    this.options = options
  }

  public enable(): void {
    if (this.options.enabled === false) return
  }

  public disable(): void {}
}
```

### 8.3 类型文件模板

适用于领域公共类型文件。

```ts
export interface ExampleState {
  enabled: boolean
}

export interface ExampleConfig {
  debug?: boolean
}

export type ExampleMode = 'auto' | 'manual'
```

### 8.4 事件映射模板

适用于类型化事件系统。

```ts
export interface ExampleEventMap {
  exampleStarted: []
  exampleCompleted: [{ duration: number }]
  exampleFailed: [{ code: string; reason: string }]
}
```

### 8.5 错误码文件模板

适用于领域错误码定义。

```ts
export const EXAMPLE_ERROR_CODES = {
  INIT_FAILED: 'C3D-EXAMPLE-001',
  INVALID_CONFIG: 'C3D-EXAMPLE-002',
} as const

export type ExampleErrorCode =
  (typeof EXAMPLE_ERROR_CODES)[keyof typeof EXAMPLE_ERROR_CODES]
```

### 8.6 Logger 或 Diagnostics 辅助模板

```ts
export interface ExampleDiagnosticContext {
  module: string
  action: string
  metadata?: Record<string, unknown>
}

export function createExampleDiagnosticContext(
  action: string,
  metadata?: Record<string, unknown>
): ExampleDiagnosticContext {
  return {
    module: 'ExampleModule',
    action,
    metadata,
  }
}
```

### 8.7 `index.ts` 导出模板

```ts
export { CerebroEngine } from './core/CerebroEngine'
export type { EngineOptions } from './core/types'
```

要求：

- 只导出公共稳定能力
- 不透传内部目录实现细节
- 不导出还未准备承诺兼容性的内部实验模块

### 8.8 Plugin 模板

```ts
import type { EngineContext } from '../core/EngineContext'
import type { CerebroPlugin } from './types'

export interface ExamplePluginOptions {
  enabled?: boolean
}

export class ExamplePlugin implements CerebroPlugin {
  public readonly name = 'ExamplePlugin'

  private readonly options: ExamplePluginOptions

  constructor(options: ExamplePluginOptions = {}) {
    this.options = options
  }

  public register(context: EngineContext): void {
    if (this.options.enabled === false) return

    void context
  }

  public dispose(): void {}
}
```

## 9. 模板使用要求

- 模板是统一骨架，不是必须一字不差复制
- 使用模板时必须删除未使用字段和空实现
- 模板中的命名必须替换为真实领域语义
- 模板不应成为制造空壳类和过度抽象的理由

## 10. 新文件创建检查清单

创建新文件前，请至少确认：

- 这个文件属于哪个领域目录
- 这个文件的职责是否单一
- 是否需要单独的 `types.ts`
- 是否需要生命周期方法
- 是否需要错误码与诊断接入
- 是否应该被 `index.ts` 暴露

## 11. 推荐目录演进策略

建议按以下方式逐步收敛目录：

1. 先把当前 `index.ts` 过重逻辑迁移到 `core`
2. 再把配置、事件、生命周期拆到独立目录
3. 再把 `render`、`scene`、`camera`、`assets` 等领域目录稳定下来
4. 最后补齐 `diagnostics`、`plugins`、`shared` 等跨阶段基础设施

## 12. 禁止事项

- 禁止把不相关逻辑长期堆在 `index.ts`
- 禁止把多个领域逻辑揉进同一目录
- 禁止把临时工具无限堆进 `utils`
- 禁止把内部实验模块直接从公共入口导出
- 禁止复制相同模板后长期不收敛命名和职责

## 13. 结语

统一目录结构和文件模板的目的，不是为了形式统一，而是为了让项目在多人协作和长期演进中保持清晰、稳定、可维护。

后续新增模块时，应优先遵循本规范，而不是临时按当前实现位置继续堆叠。
