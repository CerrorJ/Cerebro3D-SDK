# Cerebro3D-SDK 阶段 C 视觉与业务增强层清单

## 1. 文档目的

本文档用于把阶段 C 的目标拆成可执行 checklist，帮助团队明确：

- 阶段 C 应该新增哪些视觉与业务增强能力
- 当前哪些能力已经提前落入最小闭环
- 哪些能力尚未开始
- 下一轮实现建议先从哪里切入

本文档默认配合以下文档一起使用：

- [cerebro3d-task-plan.md](./cerebro3d-task-plan.md)
- [cerebro3d-phase-b-checklist.md](./cerebro3d-phase-b-checklist.md)
- [cerebro3d-standards-alignment-check.md](./cerebro3d-standards-alignment-check.md)
- [standards/cerebro3d-sdk-development-guidelines.md](./standards/cerebro3d-sdk-development-guidelines.md)

## 2. 阶段 C 目标复述

阶段 C 的目标不是单纯增加几个图形特效，而是让 SDK 开始具备更真实的业务项目接入能力。

这一阶段优先解决：

- 缺少统一阴影控制层
- 缺少后处理管线入口
- 缺少时间驱动与动画控制
- 缺少更完整的视觉反馈层
- 缺少面向对象编辑的 gizmo 入口

## 3. 当前阶段结论

结合当前实现，阶段 C 当前状态建议定义为：

- `HighlightManager` 已经提前完成最小闭环
- `TimeManager / AnimationManager / ShadowManager / PostProcessingManager / GizmoManager` 已完成首轮闭环，其中动画、阴影与后处理已进入增强版最小闭环
- 按当前任务规划与验收口径，阶段 C 可视为已完成
- 后续重点转向增强项补强深度，而不是回到从零起步阶段

当前阶段 C 状态建议口径：

- `HighlightManager`：已提前落地最小闭环
- `ShadowManager`：已完成增强版最小闭环
- `PostProcessingManager`：已完成增强版最小闭环
- `AnimationManager`：已完成增强版最小闭环
- `TimeManager`：已完成最小闭环
- `GizmoManager`：已完成最小闭环

## 4. 推荐落地顺序

建议阶段 C 按以下顺序推进：

1. `TimeManager`
2. `AnimationManager`
3. `ShadowManager`
4. `PostProcessingManager`
5. `GizmoManager`

原因是：

- 时间驱动是动画、业务 update、后处理动态参数的共同基础
- 动画能力补齐后，可以更快验证模型资产在真实业务中的可用性
- 阴影和后处理都依赖渲染层稳定入口
- Gizmo 依赖交互、选择和变换语义已经稳定

## 5. 核心模块清单

### 5.1 `TimeManager`

职责：

- 提供统一时间推进语义
- 管理 `delta / elapsed / timeScale / pause`
- 为动画、业务 update、未来后处理动态参数提供基础时间源

当前状态：

- 已完成最小闭环

首轮建议：

- 已完成统一时间推进
- 已完成时间状态快照
- 已完成与渲染循环的帧驱动边界接入

### 5.2 `AnimationManager`

职责：

- 统一承接模型动画片段播放
- 管理 `AnimationMixer`
- 提供 clip 播放、停止、暂停、恢复等稳定语义

当前状态：

- 已完成增强版最小闭环

首轮建议：

- 已支持读取模型已有 clip
- 已支持单对象 clip 播放 / 停止 / 暂停 / 恢复
- 已接入 `TimeManager` 的统一时间驱动

后续待补：

- 更丰富的播放控制语义
- 更完整的随机编排与状态过滤策略
- 更复杂的多 clip 混合与状态机能力
- 更完整的业务事件语义与高级回调编排

当前已补增强：

- 已支持稳定动画过渡事件
- 已支持稳定动画序列事件：
  - `animationSequenceStarted`
  - `animationSequenceStepChanged`
  - `animationSequenceCompleted`
- 已支持通过 `iterationCount` 控制序列总轮数：
  - `once` 模式默认 1 轮
  - `repeat-sequence` 模式默认无限轮
  - 业务侧可显式指定有限轮数
- 业务侧可通过 `engine.events` 直接消费序列生命周期，而不需要监听底层 `AnimationMixer`

### 5.3 `ShadowManager`

职责：

- 收口阴影能力配置
- 统一 `castShadow / receiveShadow`
- 管理 `shadowMapType` 与阴影质量预设

当前状态：

- 已完成增强版最小闭环

首轮建议：

- 已完成全局开关
- 已完成按对象投射 / 接收阴影控制
- 已完成第一版质量档位
- 已支持 `bias / normalBias / coverage / maxDistance` 高级调参

后续待补：

- 更丰富的灯光阴影策略
- 更复杂的阴影相机 / 级联阴影策略
- 与环境、后处理联动的更完整视觉调优

### 5.4 `PostProcessingManager`

职责：

- 统一后处理管线
- 收口 `EffectComposer` 与基础 pass
- 为 outline、bloom、FXAA 等能力提供统一入口

当前状态：

- 已完成增强版最小闭环

首轮建议：

- 已完成 composer 骨架与 RenderPass
- 已完成 Outline、Bloom 与 FXAA 基础接入
- 已完成 `performance / clarity / cinematic` 稳定组合预设
- 已完成 `performance / balanced / quality` 稳定性能质量档位
- 已完成 `outline-before-bloom / bloom-before-outline` 稳定 pass 排序语义
- 已支持 `subtle / balanced / dramatic` 稳定 Bloom 风格语义
- 已支持 `soft / balanced / bold` 稳定 Outline 风格语义
- 已支持 `neutral / vivid / filmic` 稳定输出风格语义
- 已支持 `technical / balanced / cinematic` 稳定视觉组合风格语义
- 已支持 `browse / inspect / present` 面向业务状态切换的稳定视图模式语义
- 已支持 `disabled / balanced / refined` 稳定抗锯齿风格语义
- 已支持 `manual / auto-performance / auto-balanced / auto-quality` 稳定分辨率策略
- 已支持 `resolution scale` 手动精调与 `effective resolution scale` 自动收敛
- 已支持业务侧在“预设组合”与“手动调参”之间自然切换
- 已支持 `tone mapping / exposure / output color space` 稳定输出控制
- 已支持 `outlineScope` 稳定作用域语义：
  - `all`
  - `hover-only`
  - `selection-only`
- 已支持基础语义来源与覆盖键追踪，可稳定识别当前组合是基于：
  - `preset`
  - `view-mode`
  - `visual-style`
  - `manual`
- 已支持 `restoreBaseSemantic()`，可在业务侧一键恢复当前基础后处理语义并清空叠加覆盖
- 已支持覆盖键按“当前真实差异”自动收敛；当运行态重新回到基础语义时，覆盖键会自动清空并恢复对应基础标签
- 已支持子语义标签自动恢复；当前 `qualityProfile / bloomStyle / outputStyle / antiAliasingStyle` 在重新命中其稳定语义时会自动恢复标签
- 已支持 `visualStyle` 从当前组合自动推导恢复；当当前状态重新命中 `technical / balanced / cinematic` 稳定组合时会自动恢复视觉风格标签
- 已支持 `viewMode` 从当前组合自动推导恢复；当当前状态重新命中 `browse / inspect / present` 稳定业务视图组合时会自动恢复视图模式标签

后续待补：

- 更丰富的后处理组合与排序控制
- Tone mapping、输出控制与更复杂的性能治理组合
- 更完整的业务态视觉编排与多视图语义组合能力
- 更细粒度的基础语义优先级与自动组合策略

### 5.5 `HighlightManager`

职责：

- 承接 hover / selection 的视觉高亮
- 与材质层协同，不污染业务手动覆盖
- 为后续 outline 与 selection 视觉联动提供过渡基础

当前状态：

- 已提前完成最小闭环

当前已完成：

- hover 高亮
- selection 高亮
- 独立颜色控制
- 与材质覆盖作用域协同

后续待补：

- 与 outline 后处理联动
- 更丰富的高亮策略
- 不同业务状态的视觉分层

### 5.6 `GizmoManager`

职责：

- 提供对象变换 gizmo 入口
- 与选择和变换层协同
- 为编辑器型场景提供基础交互增强

当前状态：

- 已完成最小闭环

首轮建议：

- 已接入 `TransformControls`
- 已与当前 `SelectionManager` 建立选择驱动联动
- 已完成 `mode / space / attach / detach` 稳定语义
- 已完成拖拽期间与 `OrbitControls` 的互斥处理

## 6. 当前完成矩阵

| 能力项 | 当前状态 | 当前结论 |
| --- | --- | --- |
| C1 ShadowManager | 已完成增强版最小闭环 | 已支持全局开关、质量预设、对象级 cast/receive 与高级阴影调参 |
| C2 PostProcessingManager | 已完成增强版最小闭环 | 已支持 composer、RenderPass、Outline、Bloom、FXAA、稳定组合预设、性能档位、pass 排序、Bloom/Outline/输出风格、视觉组合风格、业务态视图模式、抗锯齿风格、分辨率策略、Outline 作用域、基础语义追踪与恢复入口 |
| C3 AnimationManager | 已完成增强版最小闭环 | 已支持 clip 查询、播放、暂停、恢复、过渡、随机策略、序列编排、有限轮数控制与稳定序列事件 |
| C3 TimeManager | 已完成最小闭环 | 已支持统一时间推进、暂停、恢复与 timeScale |
| C4 HighlightManager | 已提前完成最小闭环 | 可视为阶段 C 的预落地能力 |
| C5 GizmoManager | 已完成最小闭环 | 已支持 selection 驱动 attach、mode/space 切换与拖拽态管理 |

## 7. 当前验收标准

阶段 C 真正进入“完成中”状态前，建议至少达到以下最低口径：

- 能统一控制时间推进并读取时间状态
- 能对带动画的模型播放与停止 clip
- 能打开基础阴影并控制对象投射 / 接收
- 能接入至少一条基础后处理管线
- 能对当前选中对象启用 gizmo 变换

## 8. 当前未完成项清单

当前以下内容都不应视为阶段 C 已完成：

- 更复杂的动画混合与编排回调能力
- 更完整的阴影 / 后处理高级组合策略
- 更细的后处理动画编排与多 pass 语义
- 更完整的业务态视觉模式组合与编排能力

## 9. 开发约束

- 阶段 C 继续坚持 facade-only 对外语义
- 不直接把 Three.js 原始 `AnimationMixer`、`EffectComposer`、`TransformControls` 当作主业务 API 暴露
- 先做最小闭环，再逐步补强高级参数
- 所有视觉增强都需要兼容当前材质、高亮、选择、变换链路
- 阶段 C 新能力接入后，仍需保证 playground、单测和类型检查可继续通过

## 10. 结语

阶段 C 当前已经完成第一轮最小闭环铺设，但仍不是最终形态。

`HighlightManager`、`TimeManager`、`AnimationManager`、`ShadowManager`、`PostProcessingManager`、`GizmoManager` 现已形成首轮能力基座。接下来更值得优先推进的，是围绕动画编排、阴影策略深化，以及后处理业务态视觉编排和多 pass 组合能力继续补强。
