# Cerebro3D-SDK Standards Alignment Check

更新时间：2026-04-11

## 1. 文档目的

本文档用于对照 `docs/zh/standards/` 中的标准要求，检查当前 `packages/core` 的实际实现状态，明确：

- 哪些标准已经落地
- 哪些标准仅部分落地
- 哪些标准仍处于阶段 A 之后的规划项
- 下一轮实现应优先补齐哪些差距

本文档不是替代标准文档，而是作为“标准与当前实现”的对齐记录。

## 2. 总体结论

当前核心实现已经和标准完成了更完整的一轮对齐，特别是在以下方面已经形成稳定基础：

- 对外统一门面
- 对内模块化装配
- 生命周期顺序与失败清理
- 标准错误模型与错误码
- 诊断快照与关键事件记录
- 代码边界、命名和最小暴露原则
- 阶段 A 基础架构收敛
- 阶段 B 多项能力的最小闭环

但从完整标准视角看，当前已经从“阶段 A 基础骨架已稳”推进到“阶段 B / C 核心能力已形成最小闭环并完成本轮验收，阶段 D 已进入最小实施闭环”这一状态。以下领域仍属于部分对齐：

- feature / plugin 能力体系
- 渲染后端抽象、能力探测与最小 fallback 语义
- 性能治理与性能摘要
- 测试体系
- 更丰富的业务语义 API

### 2.1 阶段矩阵

结合当前代码，阶段状态可以整理为：

- 阶段 A：可视为已完成
- 阶段 B：已完成最小闭环，但仍未达到完整能力形态
- 阶段 C：按当前任务规划与验收口径可视为已完成，但增强项仍未进入完整能力形态
- 阶段 D：进行中，已完成最小闭环但未完成完整能力对齐
- 阶段 E：未开始

阶段 B 当前矩阵如下：

- `B1 InteractionManager`：已完成最小闭环
  - 已有 hover / click / dblclick
  - 已有 pointerleave 清空、helper 过滤、稳定目标归一
- `B2 SelectionManager`：已完成最小闭环
  - 已有单选、清空、当前选中状态
  - 已有 `selectionChanged` 事件与去重
- `B3 MaterialManager / TextureManager`：已完成最小闭环
  - 已有手动颜色/线框覆盖
  - 已有颜色 / 法线 / 粗糙度 / 金属度贴图加载、应用、单通道清理
  - 已有最小纹理缓存、共享复用与按通道缓存隔离
  - 但材质工厂、采样参数、批量材质策略仍未展开
- `B4 EnvironmentManager`：已完成最小闭环
  - 当前已支持背景色、背景贴图与环境贴图分离
  - 已接入 PMREM、环境资源缓存复用、背景 / 环境强度与旋转语义
  - 但更完整的 HDRI 资产语义仍未展开
- `B5 AssetCacheManager`：已完成最小骨架
  - 已有 URL 缓存、引用计数雏形、加载结果复用
  - 已接入纹理路径和远程模型 URL 路径
  - 但还未形成更完整的资源缓存策略

阶段 D 当前矩阵如下：

- `D1 CapabilityManager`：已完成最小闭环
  - 已支持 WebGL / WebGPU 基础能力探测
  - 已支持能力摘要、feature 集合与后端解析结果写入 diagnostics
  - 已修复 dispose 后 runtime feature 残留问题
- `D2 RenderBackendManager`：已完成最小闭环
  - 已建立 `IRenderBackend` 抽象
  - 已支持 `auto | webgl | webgpu` 策略选择
  - 已支持统一 `init / render / resize / dispose`
- `D3 WebGLBackend`：已完成
  - 已从旧渲染链路中抽离为独立后端实现
  - 已纳入统一 runtime info / diagnostics 语义
- `D4 WebGPUBackend`：已完成最小闭环
  - 已接入 `three/webgpu` 与异步初始化
  - 已支持最小场景渲染
  - 已对 `environment / postprocessing / shadow` 中仍依赖 WebGL 的能力做显式能力分支与保守降级
  - 但尚未补齐 WebGPU 下这些能力的正式实现与更完整语义
- `D5 引擎启动异步化`：已完成
  - 已通过 `CerebroEngine.create(...)` / `EngineKernel.create(...)` 统一承接异步启动
  - 已与 WebGPU backend 的异步初始化对齐

## 3. 对齐结果

### 3.1 开发规范对齐

#### 已对齐

- 对外统一门面已落地，业务侧通过 `CerebroEngine.create(...)` 接入。
- 对外 API 没有直接暴露内部目录结构。
- 初始化流程为异步工厂模式，具备失败中断与诊断记录。
- 内部已按 `core / config / events / lifecycle / render / scene / camera / controls / assets / diagnostics` 分层。
- 生命周期已有 `register / init / start / dispose` 执行链，并支持初始化失败后的安全清理。
- 诊断能力已覆盖 SDK 版本、后端、能力摘要、资源加载摘要、运行环境摘要、场景摘要、最近事件、最近错误。
- `interaction/` 已进入最小骨架阶段，当前通过类型化事件承接点击/悬停/双击的交互结果快照。
- `selection` 已进入最小闭环阶段，当前具备选中状态读取、清空选择与 `selectionChanged` 事件。
- `environment` 已进入增强版最小闭环阶段，当前具备 background / environment 分离、贴图加载、PMREM 与缓存复用。
- `environment` 已进一步具备背景 / 环境强度与水平旋转调节语义。
- `materials` 已进入最小闭环阶段，当前具备颜色/线框覆盖与作用域叠加模型。
- `highlight` 已进入最小闭环阶段，当前具备 hover / selection 高亮控制。
- `textures` 已进入增强版最小闭环阶段，当前具备颜色 / 法线 / 粗糙度 / 金属度贴图加载、应用、单通道清理与按通道缓存复用。
- `transform` 已正式接入稳定 facade，不再只是场景工具文件存在。
- `asset cache` 已进入最小骨架阶段，当前统一承接纹理与远程模型 URL 缓存。
- `asset cache` 已进一步具备失败记录与基础重试语义。
- `time` 已进入最小闭环阶段，当前已具备统一时间推进、暂停、恢复与 timeScale 语义。
- `animation` 已进入增强版最小闭环阶段，当前已具备模型 clip 注册、查询、播放、暂停、恢复、显式过渡与随机过渡基础语义。
- `animation` 已继续增强到序列编排语义，当前已支持按 clip 列表顺序自动串播并在状态快照中暴露活动序列信息。
- `animation` 已继续增强到有限轮数编排语义，当前已支持通过 `iterationCount` 控制序列总轮数，并在活动序列状态中暴露当前轮次。
- `animation` 已继续增强到稳定序列事件语义，当前已支持通过 `engine.events` 消费 `animationSequenceStarted / animationSequenceStepChanged / animationSequenceCompleted`。
- `shadow` 已进入增强版最小闭环阶段，当前已具备全局开关、质量预设、对象级 cast/receive 控制，以及 `bias / normalBias / coverage / maxDistance` 调参语义。
- `postprocessing` 已进入增强版最小闭环阶段，当前已具备 composer、RenderPass、Outline、Bloom、FXAA、稳定组合预设、性能质量档位、pass 排序、Bloom/Outline/输出风格、视觉组合风格、业务态视图模式、抗锯齿风格、稳定分辨率策略，以及 `tone mapping / exposure / output color space` 语义。
- `postprocessing` 已继续增强到稳定 Outline 作用域语义，当前已支持通过 `outlineScope` 控制 `all / hover-only / selection-only`。
- `postprocessing` 已继续增强到业务态视图模式语义，当前已支持通过 `viewMode` 控制 `browse / inspect / present`。
- `postprocessing` 已继续增强到基础语义追踪与覆盖恢复语义，当前可通过 `semanticBase / overrideKeys` 读取当前基础来源与叠加覆盖，并通过 `restoreBaseSemantic()` 恢复基础组合。
- `postprocessing` 已进一步增强到差异自动收敛语义，当前 `overrideKeys` 反映的是“当前仍偏离基础语义的维度”，而不是历史操作记录；当状态回到基础组合时可自动恢复基础标签。
- `postprocessing` 已进一步增强到子语义自动恢复语义，当前 `qualityProfile / bloomStyle / outputStyle / antiAliasingStyle` 在重新命中其稳定组合时会自动恢复标签。
- `postprocessing` 已进一步增强到视觉组合自动推导恢复语义，当前 `visualStyle` 可在当前状态重新命中稳定组合时自动恢复标签。
- `postprocessing` 已进一步增强到业务视图自动推导恢复语义，当前 `viewMode` 可在当前状态重新命中稳定业务视图组合时自动恢复标签。
- `gizmo` 已进入最小闭环阶段，当前已具备 selection 驱动 attach、mode/space 切换与拖拽态控制。

#### 部分对齐

- 当前对外 API 已经超出纯阶段 A 范畴，但业务语义 API 仍不算丰富，例如尚未提供 HDRI 环境、`focusObject`、批量变换、实例化策略等更高层能力。
- 高级能力没有形成正式的 `feature` 开关体系，当前只有基础配置与诊断配置。
- Escape Hatch / 底层受控扩展口尚未正式设计并文档化。
- 已接入系统化 `vitest` 单测，当前已覆盖 facade、诊断、高风险边界、交互、选择、环境、材质、高亮、纹理、缓存与变换链路，但离完整测试体系仍有距离。

#### 未对齐 / 延后到后续阶段

- `capabilities/` 已建立最小模块并开始承接后端能力探测、后端选择与 diagnostics 写入；`plugins/` 仍未建立。
- `interaction/`、`selection/`、`environment/`、`materials/`、`textures/`、`highlight/` 已建立最小骨架或最小闭环，但距离完整业务层能力仍有差距。
- WebGL backend、后端选择管理器、能力探测与最小 WebGPU backend 已落地，但 WebGPU 配套能力矩阵与更完整 fallback 语义仍未完成。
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

- 推荐目录中的 `materials/`、`textures/`、`environment/`、`interaction/` 已创建。
- `highlight/` 也已落地，虽然原始模板未单列，但当前属于合理扩展。
- `capabilities/` 已创建并承接最小能力探测骨架；`plugins/` 仍未创建。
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
- `engine.diagnostics.getSnapshot()` 已作为统一诊断快照入口对外暴露。

#### 部分对齐

- 诊断快照已经具备资源摘要和环境摘要，但尚未包含：
  - 插件列表
  - 最近降级记录
  - 性能摘要
  - feature 配置摘要
- 当前实现支持错误记录与基础事件记录，但还没有正式的“降级记录模型”。

#### 未对齐 / 延后到后续阶段

- WebGPU 初始化失败 -> WebGL fallback 的完整诊断链路与事件语义尚未建立；当前仍以保守显式策略为主。
- 插件失败、交互失败、性能降级等错误域和事件流尚未建立。

## 4. 当前实现与标准的主要差距

当前最需要关注的不是“代码质量退化”，而是“标准已经定义，但能力还没进入实现阶段”的差距：

1. 渲染后端能力探测、最小后端选择和最小 WebGPU backend 已落地，但 WebGPU 配套能力矩阵与更丰富 fallback 策略仍未完成。
2. feature / plugin 能力模型未落地。
3. 性能治理与性能摘要未落地。
4. 阶段 B 多个能力已进入核心实现，但仍停留在最小闭环，不是完整业务层。
5. 阶段 C 当前已完成 `time / animation / shadow / postprocessing / gizmo` 五条最小闭环，其中 `animation / shadow / postprocessing` 已进入增强版最小闭环；动画已补到稳定序列编排、有限轮数与序列事件语义，后处理已补到稳定抗锯齿、分辨率策略、Outline 作用域、业务态视图模式，以及基础语义追踪与恢复语义，但整体仍缺少更完整的高级语义、编排能力和组合能力。
6. 自动化测试覆盖面已经显著扩大，但仍缺少更系统的集成测试和回归测试策略。

## 5. 下一轮建议优先级

### P0

- 继续扩展 `capabilities/` 与 render backend 配套能力矩阵，补齐 WebGPU 下 `environment / postprocessing / shadow` 的正式实现或正式禁用语义。
- 为 diagnostics 与 facade 继续补齐后端选择结果文档、事件和更完整的降级记录模型。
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

截至 2026-04-11，`Cerebro3D-SDK` 当前实现已经可以视为完成阶段 A，并且在阶段 B 上已经形成交互、选择、环境、材质、高亮、纹理、缓存、变换等多条最小闭环链路；阶段 C 也已完成 `time / animation / shadow / postprocessing / gizmo` 五条最小闭环，其中动画、阴影与后处理都已补到增强版最小闭环；阶段 D 现已进入进行中状态，并已完成能力探测、后端抽象、WebGL backend 抽离、最小 WebGPU backend 与异步引擎启动。

下一阶段工作的重点，不再是继续大规模修正当前基础骨架，而是围绕标准中尚未实现的能力层继续推进：

- WebGPU 配套能力矩阵
- feature / plugin
- fallback
- 性能治理
- 更完整的业务语义 API

建议下次开始节点：

- 从阶段 D 的后续配套节点开始，优先收敛 WebGPU 下 environment / postprocessing / shadow 的正式能力边界
- 然后补 `fallback` 事件、降级记录摘要与 `feature` 配置骨架



## 2026-04-15 增量补充

本轮对齐新增完成：

- render backend 的最小 fallback 语义已从“保守描述”升级为“正式摘要模型”：
  - `CapabilitySummary` 新增 `selectionMode / selectionReason`
  - 已能区分显式请求、`auto` 稳定默认值与 `auto` 回退路径
- diagnostics 已补正式事件：
  - `rendererAutoDefaultSelected`
  - `rendererFallbackApplied`
- diagnostics snapshot 已补 `featureConfig` 摘要。
- 最小 `feature` 配置结构已进入 `ConfigManager`，当前至少覆盖：
  - `environment`
  - `postprocessing`
  - `shadow`

这意味着以下差距已收敛：

- “当前实现支持错误记录与基础事件记录，但还没有正式的降级记录模型”这一判断已不再完全成立；
  当前已经具备正式的后端选择摘要与自动回退事件，但“最近降级记录缓冲区”仍未独立建模。
- “建立最小 `feature` 配置结构”这一 P0 项已完成最小骨架，后续重点转为让该骨架承接真实能力门控。

下一轮建议优先级继续保持：

- 继续扩展 `capabilities/` 与 render backend 配套能力矩阵，补齐 WebGPU 下 `environment / postprocessing / shadow` 的正式实现或正式禁用语义。
- 让最小 `feature` 配置骨架逐步承接真实灰度与能力门控，而不是停留在 diagnostics 摘要层。
- 若继续补 diagnostics，优先增加“最近降级记录摘要”而不是重复扩展松散事件。
