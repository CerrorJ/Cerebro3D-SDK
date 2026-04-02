# Cerebro3D-SDK 阶段 A 首批核心文件脚手架清单

## 1. 文档目的

本文档用于把阶段 A 的基础架构收敛任务进一步落成可执行的文件级 checklist，帮助团队明确：

- 第一批应该先创建哪些文件
- 每个文件负责什么
- 文件之间的依赖顺序是什么
- 哪些文件是后续所有能力扩展的基础

本文档默认配合以下文档一起使用：

- [cerebro3d-task-plan.md](./cerebro3d-task-plan.md)
- [standards/cerebro3d-directory-template-guidelines.md](./standards/cerebro3d-directory-template-guidelines.md)
- [standards/cerebro3d-sdk-development-guidelines.md](./standards/cerebro3d-sdk-development-guidelines.md)
- [standards/cerebro3d-coding-standards.md](./standards/cerebro3d-coding-standards.md)
- [standards/cerebro3d-error-diagnostics-guidelines.md](./standards/cerebro3d-error-diagnostics-guidelines.md)

## 2. 阶段 A 目标复述

阶段 A 的目标不是“多做几个 manager”，而是先把 SDK 从当前单体入口重构为一个可持续扩展的内核框架。

这一阶段优先解决：

- 入口职责过重
- 配置散落
- 事件未类型化
- 生命周期不清晰
- 相机与控制器耦合
- 渲染、对象、包围盒能力没有独立层

## 3. 推荐落地顺序

建议按照以下顺序推进：

1. 先建 `core`、`config`、`events`、`lifecycle` 的底座文件
2. 再建 `scene`、`camera`、`controls`、`render` 的领域骨架
3. 然后补 `diagnostics` 的最小闭环
4. 最后再把旧 `index.ts` 逻辑逐步迁移到新目录结构

原因是：

- 没有底层上下文、配置、事件和生命周期，后续 manager 目录即使建出来也会继续耦合
- 没有诊断和错误收口，迁移过程中会比较难定位问题

## 4. 首批必须创建的目录

建议阶段 A 第一轮先建这些目录：

```text
packages/core/src/
  core/
  config/
  events/
  lifecycle/
  scene/
  camera/
  controls/
  render/
  diagnostics/
```

这轮先不要求一次性把所有未来目录都补齐，重点是先把基础骨架稳定下来。

## 5. 核心文件清单

以下文件建议作为阶段 A 首批脚手架。

### 5.1 `core`

#### `packages/core/src/core/types.ts`

职责：

- 定义 `EngineOptions`
- 定义核心上下文类型引用
- 定义基础运行状态类型

优先级：

- P0

前置依赖：

- 无

原因：

- 后续 `ConfigManager`、`CerebroEngine`、`EngineKernel` 都会依赖它

#### `packages/core/src/core/EngineContext.ts`

职责：

- 定义模块共享的上下文容器
- 统一管理跨模块依赖注入入口

优先级：

- P0

前置依赖：

- `core/types.ts`

原因：

- 没有 `EngineContext`，各 manager 很容易继续构造器层层传参

#### `packages/core/src/core/EngineKernel.ts`

职责：

- 负责核心模块注册、初始化和销毁调度
- 挂接配置、事件、生命周期、诊断等基础设施

优先级：

- P0

前置依赖：

- `core/EngineContext.ts`
- `config/ConfigManager.ts`
- `events/TypedEventBus.ts`
- `lifecycle/LifecycleManager.ts`

原因：

- 它是“门面入口”和“内部模块装配”的桥梁

#### `packages/core/src/core/CerebroEngine.ts`

职责：

- 作为对外统一门面
- 提供 `create(...)` 工厂方法
- 不直接承担复杂模块初始化细节

优先级：

- P0

前置依赖：

- `core/EngineKernel.ts`

原因：

- 这是业务侧主入口，必须尽早稳定接口形态

### 5.2 `config`

#### `packages/core/src/config/types.ts`

职责：

- 定义配置对象结构
- 拆分 renderer、camera、controls、assets、diagnostics 等配置类型

优先级：

- P0

前置依赖：

- `core/types.ts`

#### `packages/core/src/config/defaults.ts`

职责：

- 统一维护默认配置

优先级：

- P0

前置依赖：

- `config/types.ts`

#### `packages/core/src/config/ConfigManager.ts`

职责：

- 负责配置收口
- 提供默认配置、合并结果和配置读取接口

优先级：

- P0

前置依赖：

- `config/types.ts`
- `config/defaults.ts`

原因：

- 当前 `index.ts` 中已有默认值散落，应优先迁移

### 5.3 `events`

#### `packages/core/src/events/event-map.ts`

职责：

- 定义 `EngineEventMap`
- 统一事件名与 payload 类型

优先级：

- P0

前置依赖：

- 无

#### `packages/core/src/events/event-types.ts`

职责：

- 定义通用事件辅助类型

优先级：

- P1

前置依赖：

- `events/event-map.ts`

#### `packages/core/src/events/TypedEventBus.ts`

职责：

- 提供类型安全的 `on`、`off`、`emit`

优先级：

- P0

前置依赖：

- `events/event-map.ts`
- `events/event-types.ts`

原因：

- 这是后续模块协作的基础管道

### 5.4 `lifecycle`

#### `packages/core/src/lifecycle/types.ts`

职责：

- 定义 `register/init/start/update/dispose` 生命周期接口

优先级：

- P0

前置依赖：

- 无

#### `packages/core/src/lifecycle/LifecycleManager.ts`

职责：

- 统一管理模块生命周期顺序
- 统一处理初始化失败和销毁流程

优先级：

- P0

前置依赖：

- `lifecycle/types.ts`

### 5.5 `diagnostics`

#### `packages/core/src/diagnostics/types.ts`

职责：

- 定义日志级别、诊断事件、错误对象、快照类型

优先级：

- P0

前置依赖：

- 无

#### `packages/core/src/diagnostics/error-codes.ts`

职责：

- 收敛阶段 A 首批错误码

优先级：

- P0

前置依赖：

- 无

#### `packages/core/src/diagnostics/Logger.ts`

职责：

- 统一日志出口

优先级：

- P1

前置依赖：

- `diagnostics/types.ts`

#### `packages/core/src/diagnostics/DiagnosticsManager.ts`

职责：

- 收集关键事件、错误、后端选择和降级信息

优先级：

- P1

前置依赖：

- `diagnostics/types.ts`
- `diagnostics/error-codes.ts`
- `diagnostics/Logger.ts`

### 5.6 `scene`

#### `packages/core/src/scene/types.ts`

职责：

- 定义场景对象、包围盒、变换相关公共类型

优先级：

- P1

前置依赖：

- 无

#### `packages/core/src/scene/SceneManager.ts`

职责：

- 承接原有场景实例管理逻辑

优先级：

- P1

前置依赖：

- `scene/types.ts`
- `core/EngineContext.ts`

#### `packages/core/src/scene/ObjectManager.ts`

职责：

- 统一 `add/remove/find/traverse/dispose`

优先级：

- P1

前置依赖：

- `scene/SceneManager.ts`

#### `packages/core/src/scene/TransformManager.ts`

职责：

- 管理对象位置、旋转、缩放等基础变换

优先级：

- P1

前置依赖：

- `scene/ObjectManager.ts`

#### `packages/core/src/scene/BoundsManager.ts`

职责：

- 管理包围盒、中心点、尺寸与 fit 数据计算

优先级：

- P1

前置依赖：

- `scene/ObjectManager.ts`

### 5.7 `camera`

#### `packages/core/src/camera/types.ts`

职责：

- 定义相机配置、相机状态和 fit 结果类型

优先级：

- P1

前置依赖：

- `config/types.ts`

#### `packages/core/src/camera/CameraManager.ts`

职责：

- 只负责相机本体和相机状态

优先级：

- P1

前置依赖：

- `camera/types.ts`
- `core/EngineContext.ts`

#### `packages/core/src/camera/CameraFitManager.ts`

职责：

- 承接自动聚焦和视角适配逻辑

优先级：

- P2

前置依赖：

- `camera/CameraManager.ts`
- `scene/BoundsManager.ts`

### 5.8 `controls`

#### `packages/core/src/controls/types.ts`

职责：

- 定义控制器配置与状态

优先级：

- P1

前置依赖：

- `config/types.ts`

#### `packages/core/src/controls/ControlsManager.ts`

职责：

- 管理 OrbitControls 或后续输入控制抽象

优先级：

- P1

前置依赖：

- `controls/types.ts`
- `camera/CameraManager.ts`

### 5.9 `render`

#### `packages/core/src/render/types.ts`

职责：

- 定义渲染配置、渲染状态、视口信息

优先级：

- P1

前置依赖：

- `config/types.ts`

#### `packages/core/src/render/interfaces.ts`

职责：

- 定义渲染后端抽象接口

优先级：

- P1

前置依赖：

- `render/types.ts`

#### `packages/core/src/render/RenderBackendManager.ts`

职责：

- 承接现有 `RendererManager` 的后续演进方向

优先级：

- P2

前置依赖：

- `render/interfaces.ts`

#### `packages/core/src/render/RenderLoopManager.ts`

职责：

- 拆出渲染循环逻辑

优先级：

- P1

前置依赖：

- `render/types.ts`

#### `packages/core/src/render/ViewportManager.ts`

职责：

- 拆出 resize、pixel ratio、viewport 管理逻辑

优先级：

- P1

前置依赖：

- `render/types.ts`

## 6. 第一轮最小闭环建议

如果希望先以最小成本完成一轮骨架搭建，建议先只做以下文件：

```text
packages/core/src/
  core/types.ts
  core/EngineContext.ts
  core/EngineKernel.ts
  core/CerebroEngine.ts
  config/types.ts
  config/defaults.ts
  config/ConfigManager.ts
  events/event-map.ts
  events/TypedEventBus.ts
  lifecycle/types.ts
  lifecycle/LifecycleManager.ts
  diagnostics/types.ts
  diagnostics/error-codes.ts
  scene/SceneManager.ts
  camera/CameraManager.ts
  controls/ControlsManager.ts
  render/RenderLoopManager.ts
  render/ViewportManager.ts
  index.ts
```

这批文件建完后，就已经能形成：

- 一个对外统一门面
- 一套基础上下文和生命周期模型
- 一套统一配置入口
- 一套类型化事件基础设施
- 一轮相机 / controls / render 的职责拆分入口

## 7. 迁移策略建议

建议迁移方式如下：

1. 先创建新文件骨架，不立刻删除旧实现
2. 把旧 `index.ts` 的默认值和初始化流程逐步迁到 `ConfigManager` 和 `EngineKernel`
3. 把事件收口到 `TypedEventBus`
4. 把相机与 controls 逻辑分离
5. 把渲染循环和 resize 逻辑分离
6. 最后让 `index.ts` 仅做稳定导出

## 8. 首批验收标准

阶段 A 第一轮脚手架落地后，建议至少满足：

- 新目录结构已建立
- 核心文件命名与职责清晰
- `CerebroEngine` 不再直接承担全部初始化细节
- 默认配置已有统一收口位置
- 事件系统已有类型入口
- 相机、控制器、渲染循环、视口已经出现独立骨架
- playground 仍可继续运行

## 9. 禁止事项

- 禁止一边重构一边继续把新逻辑堆回旧 `index.ts`
- 禁止目录先建出来，但职责仍然全部耦合在单个文件里
- 禁止没有事件、配置、生命周期基础设施就继续扩 manager 数量
- 禁止在第一轮脚手架阶段过早引入过多高级能力

## 10. 结语

阶段 A 的本质是“为未来所有阶段打底”，不是简单做目录美化。

先把核心文件脚手架搭稳，后面的能力扩展、灰度控制、降级处理、诊断体系和双后端接入才会真正顺起来。
