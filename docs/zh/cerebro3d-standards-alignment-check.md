# Cerebro3D-SDK Standards Alignment Check

更新时间：2026-04-03

## 1. 文档目的

本文档用于对照 `docs/zh/standards/` 中的标准要求，检查当前 `packages/core` 的实际实现状态，明确：

- 哪些标准已经落地
- 哪些标准仅部分落地
- 哪些标准仍处于阶段 A 之后的规划项
- 下一轮实现应优先补齐哪些差距

本文档不是替代标准文档，而是作为“标准与当前实现”的对齐记录。

## 2. 总体结论

当前核心实现已经和标准完成了第一轮较高强度对齐，特别是在以下方面已经形成稳定基础：

- 对外统一门面
- 对内模块化装配
- 生命周期顺序与失败清理
- 标准错误模型与错误码
- 诊断快照与关键事件记录
- 代码边界、命名和最小暴露原则

但从完整标准视角看，当前仍处于“阶段 A 基础骨架已稳，阶段 B/C 能力尚未落地”的状态。以下领域仍属于部分对齐：

- feature / plugin 能力体系
- 渲染后端抽象与 fallback
- 性能治理与性能摘要
- 测试体系
- 更丰富的业务语义 API

## 3. 对齐结果

### 3.1 开发规范对齐

#### 已对齐

- 对外统一门面已落地，业务侧通过 `CerebroEngine.create(...)` 接入。
- 对外 API 没有直接暴露内部目录结构。
- 初始化流程为异步工厂模式，具备失败中断与诊断记录。
- 内部已按 `core / config / events / lifecycle / render / scene / camera / controls / assets / diagnostics` 分层。
- 生命周期已有 `register / init / start / dispose` 执行链，并支持初始化失败后的安全清理。
- 诊断能力已覆盖 SDK 版本、后端、能力摘要、资源加载摘要、运行环境摘要、最近事件、最近错误。

#### 部分对齐

- 当前对外 API 仍以阶段 A 核心能力为主，业务语义 API 还不够丰富，例如尚未提供 `setEnvironment`、`focusObject`、`selectObject` 等更高层能力。
- 高级能力没有形成正式的 `feature` 开关体系，当前只有基础配置与诊断配置。
- Escape Hatch / 底层受控扩展口尚未正式设计并文档化。

#### 未对齐 / 延后到后续阶段

- `capabilities/`、`plugins/`、`interaction/`、`environment/` 等目录尚未建成正式模块。
- WebGPU / WebGL 双后端抽象与 fallback 尚未实现。
- 插件注册、插件生命周期、插件诊断链路尚未实现。

### 3.2 编码规范对齐

#### 已对齐

- 核心链路已使用 TypeScript 严格类型，不依赖 `any`。
- 关键错误统一收敛到 `CerebroError`。
- 关键边界类型已显式建模，例如：
  - `DiagnosticsSnapshot`
  - `EngineEventMap`
  - `ModelLoadRequestContext`
  - `RendererDiagnosticsStateInput`
- 生命周期、模块装配、诊断、加载逻辑均已拆入独立领域文件。
- 关键状态采用最小暴露原则，视口状态与引擎状态使用受控 getter 暴露。
- 多处命名已从偏底层的 `instance` 调整为更有语义的：
  - `sceneGraph`
  - `activeCamera`
  - `orbitControls`
  - `isReady`

#### 部分对齐

- 仍有少量模块采用 `!` definite assignment 方式持有运行时对象，例如灯光和 helper，这在当前可接受，但后续可以进一步改成显式可空字段 + 私有 getter，减少隐式初始化约定。
- 部分 import 分组顺序仍是“基本可读”而非“全仓严格统一”；这不影响行为，但还可以继续统一。
- 部分公共 API 还缺少面向使用者的注释或单独文档说明。

#### 当前建议

- 后续新增模块优先延续 `EngineContext + Manager + types.ts` 的模式。
- 新增运行时对象持有类时，优先使用 `private xxx: T | null = null` + 受控 getter，而不是 `private xxx!: T`。

### 3.3 目录与模板规范对齐

#### 已对齐

- 当前核心目录结构与阶段 A 脚手架保持一致。
- `assets/types.ts`、`diagnostics/types.ts`、`render/types.ts` 等领域类型文件已经开始按目录就近收敛。
- `EngineModules.ts` 已将模块装配职责从 `EngineKernel.ts` 中拆出，符合核心目录职责。

#### 部分对齐

- 目前 `core` 下新增了 `EngineModules.ts`，它属于阶段 A 的合理拆分，但标准文档的目录清单尚未体现该文件。
- `render/interfaces.ts` 仍然存在，当前是合理的抽象边界，但未来若 render 抽象扩展较多，可考虑进一步并入 `types.ts` 或拆成更明确的接口文件。

#### 未对齐 / 延后到后续阶段

- 推荐目录中的 `capabilities/`、`plugins/`、`materials/`、`textures/`、`environment/`、`interaction/` 尚未创建。
- `shared/` 目录尚未建立；当前暂时没有强需求，但后续跨领域工具增多时应集中收口。

### 3.4 错误码与诊断规范对齐

#### 已对齐

- 错误码采用 `C3D-[DOMAIN]-[NUMBER]` 格式。
- 已有 `CORE / LIFECYCLE / RENDER / ASSET / EVENT / CONTROL` 等错误域。
- `CerebroErrorPayload` 已包含：
  - `code`
  - `level`
  - `message`
  - `module`
  - `phase`
  - `action`
  - `cause`
  - `context`
  - `fallbackApplied`
  - `fallbackTarget`
  - `suggestion`
  - `timestamp`
- 初始化、销毁、渲染器创建、渲染循环、资源加载、事件监听失败等关键路径已有诊断记录。
- `engine.diagnostics.getSnapshot()` 与 `engine.getDiagnosticsSnapshot()` 均可用。

#### 部分对齐

- 诊断快照已经具备资源摘要和环境摘要，但尚未包含：
  - 插件列表
  - 最近降级记录
  - 性能摘要
  - feature 配置摘要
- 当前实现支持错误记录与基础事件记录，但还没有正式的“降级记录模型”。

#### 未对齐 / 延后到后续阶段

- WebGPU 初始化失败 -> WebGL fallback 的诊断链路尚未存在，因为双后端机制尚未实现。
- 插件失败、交互失败、性能降级等错误域和事件流尚未建立。

## 4. 当前实现与标准的主要差距

当前最需要关注的不是“代码质量退化”，而是“标准已经定义，但能力还没进入实现阶段”的差距：

1. 渲染后端能力探测与 fallback 体系未落地。
2. feature / plugin 能力模型未落地。
3. 性能治理与性能摘要未落地。
4. 交互、环境、材质、纹理等业务层能力尚未进入核心实现。
5. 自动化测试尚未建立。

## 5. 下一轮建议优先级

### P0

- 增补 `capabilities/` 最小骨架，承接后端能力探测结果。
- 为 renderer 补一层后端选择结果模型，先把“当前只有 WebGL”也显式建模。
- 建立最小 `feature` 配置结构，为后续能力灰度预留入口。

### P1

- 补 `plugins/` 目录与最小插件注册接口骨架。
- 为 diagnostics snapshot 增加 `feature` 配置摘要与降级记录摘要。
- 开始补第一批测试，至少覆盖：
  - 引擎初始化失败
  - 重复销毁
  - 非法状态调用
  - 加载失败诊断记录

### P2

- 补 `interaction/`、`environment/` 等第二层能力目录骨架。
- 为对外公共 API 增加更系统的使用文档和异常说明。

## 6. 结论

截至 2026-04-03，`Cerebro3D-SDK` 当前实现已经基本符合阶段 A 目标，并且在编码规范、生命周期、安全清理、错误模型和诊断能力上达到了“可持续扩展”的基础线。

下一阶段工作的重点，不再是继续大规模修正当前基础骨架，而是围绕标准中尚未实现的能力层继续推进：

- 能力探测
- feature / plugin
- fallback
- 性能治理
- 测试体系
