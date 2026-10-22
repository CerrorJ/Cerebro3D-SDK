# Cerebro3D-SDK 错误码与诊断规范

## 1. 文档目的

本文档用于统一 `Cerebro3D-SDK` 的错误模型、错误码设计、日志格式、诊断输出与问题定位方式，确保 SDK 在复杂业务场景下具备以下能力：

- 关键失败可识别
- 问题来源可定位
- 兼容与降级路径可追踪
- 运行状态可观测
- 业务侧与平台侧都能获得可理解的信息

本文档是 [cerebro3d-sdk-development-guidelines.md](./cerebro3d-sdk-development-guidelines.md) 的配套子规范。

## 2. 适用范围

以下场景必须遵循本规范：

- 引擎创建与初始化
- 渲染后端选择
- 资源加载与解析
- 交互、选择、高亮等运行时能力
- WebGPU / WebGL 能力探测与 fallback
- 插件注册、初始化与销毁
- 性能降级、能力禁用、恢复与重试

## 3. 总体原则

- 关键错误必须标准化，不允许长期依赖裸字符串错误
- 所有关键失败都应有错误码、错误级别、来源模块和上下文
- 日志必须统一出口，禁止重要错误分散打印
- 任何自动降级都必须记录原因与结果
- 面向业务侧的信息应简洁可理解，面向诊断侧的信息应完整可追踪
- 错误处理与诊断设计必须从第一阶段就纳入，而不是作为事后补丁

## 4. 错误分级

推荐统一采用以下错误级别：

- `fatal`：核心流程无法继续，通常导致引擎创建失败或主能力不可用
- `error`：某项功能失败，但系统整体仍可继续运行
- `warn`：触发降级、兼容分支、非理想路径或潜在风险
- `info`：重要状态变化、初始化结果、后端选择结果
- `debug`：仅用于调试细节，不建议默认输出到生产环境

## 5. 错误码设计规范

### 5.1 错误码目标

错误码必须用于解决以下问题：

- 快速识别错误类别
- 让日志、埋点、监控和工单系统可聚合
- 让文档、排查手册和代码逻辑建立统一映射

### 5.2 错误码格式

建议统一采用以下格式：

```text
C3D-[DOMAIN]-[NUMBER]
```

例如：

```text
C3D-CORE-001
C3D-RENDER-003
C3D-ASSET-014
```

### 5.3 错误域建议

建议使用以下错误域：

- `CORE`
- `CONFIG`
- `EVENT`
- `LIFECYCLE`
- `CAPABILITY`
- `RENDER`
- `SCENE`
- `CAMERA`
- `CONTROL`
- `ASSET`
- `MATERIAL`
- `TEXTURE`
- `ENV`
- `INTERACTION`
- `SELECTION`
- `PLUGIN`
- `DIAG`

### 5.4 编号规则

- 每个错误域独立编号
- 编号固定长度，建议从 `001` 开始
- 一旦对外发布，不应随意复用已废弃错误码
- 被废弃的错误码应在文档中标记状态，但尽量保留历史记录

## 6. 标准错误对象规范

所有关键错误最终都应收敛为标准错误对象。推荐结构如下：

```ts
interface CerebroErrorPayload {
  code: string
  level: 'fatal' | 'error' | 'warn' | 'info'
  message: string
  module: string
  phase?: 'register' | 'init' | 'start' | 'update' | 'dispose'
  action?: string
  cause?: unknown
  context?: Record<string, unknown>
  fallbackApplied?: boolean
  fallbackTarget?: string
  recovered?: boolean
  recoveredBy?: string | null
  recoveryReason?: string | null
  suggestion?: string
  timestamp: number
}
```

字段要求如下：

- `code`：稳定错误码
- `level`：错误级别
- `message`：面向业务侧或调用侧的可理解描述
- `module`：错误来源模块
- `phase`：出错阶段
- `action`：触发动作，例如 `createEngine`、`loadModel`、`selectObject`
- `cause`：原始异常对象
- `context`：补充上下文
- `fallbackApplied`：是否已执行降级
- `fallbackTarget`：降级目标
- `recovered`：原始失败是否后来已被成功恢复接住
- `recoveredBy`：执行恢复的模块、backend 或恢复路径
- `recoveryReason`：恢复发生的原因摘要
- `suggestion`：建议动作
- `timestamp`：错误生成时间

## 7. 错误消息规范

### 7.1 面向业务侧

业务侧消息应满足：

- 语义清晰
- 不暴露过多底层技术噪音
- 能说明失败对象与下一步建议

推荐风格：

- “模型加载失败，当前文件格式暂不支持”
- “WebGPU 初始化失败，已自动切换到 WebGL”
- “目标容器不存在，无法创建 3D 引擎”

### 7.2 面向诊断侧

诊断消息应额外补充：

- 模块名
- 阶段
- 具体配置
- 资源地址或对象标识
- 浏览器能力探测结果
- 原始异常摘要

## 8. 日志规范

### 8.1 日志统一出口

- 所有正式日志必须通过统一日志模块输出
- 禁止关键路径长期保留零散的 `console.log` 或 `console.error`
- 日志系统应支持级别控制、环境控制与后续接入埋点平台

### 8.2 推荐日志字段

推荐每条关键日志至少包含：

- `timestamp`
- `level`
- `module`
- `event`
- `message`
- `code`
- `phase`
- `context`

### 8.3 日志输出策略

- 开发环境允许更详细的 `debug` 输出
- 生产环境默认收敛到 `info`、`warn`、`error`、`fatal`
- 高频循环日志默认关闭，避免污染控制台与监控系统

## 9. 诊断事件规范

以下关键事件建议统一纳入诊断流：

- 引擎创建开始
- 引擎创建成功
- 引擎创建失败
- 渲染后端探测开始
- 渲染后端选择结果
- WebGPU 初始化失败
- 自动 fallback 触发
- feature 启用
- feature 禁用
- 资源加载开始
- 资源加载成功
- 资源加载失败
- 插件注册失败
- 插件初始化失败
- 模块销毁失败

每个诊断事件都应尽量包含：

- 事件名
- 模块名
- 阶段
- 关联对象或资源
- 成功 / 失败状态
- 错误码或降级信息

## 10. Fallback 与降级记录规范

任何降级都必须可追踪，至少记录以下内容：

- 原始目标能力
- 降级触发原因
- 降级后的能力路径
- 对业务行为的影响
- 是否需要用户显式感知

典型场景包括：

- WebGPU 降级到 WebGL
- 高级后处理降级为基础渲染
- HDR 环境关闭并退回默认灯光
- 高精度效果关闭并保留基础交互

### 10.1 三条诊断通道职责

当一个运行时问题同时涉及失败、回退与恢复时，必须区分不同通道的职责，避免把所有信息堆到同一处。

- `recentEvents`
  - 负责表达真实生命周期时序，例如初始化失败、fallback 应用、恢复成功是否真的发生过。
- `recentErrors`
  - 负责表达“失败曾经发生过”以及“这个失败后来是否已被恢复接住”。
- `recentDegradations`
  - 负责表达更稳定的降级摘要，而不是重复记录完整生命周期。

### 10.2 recovered failure 适用边界

`recovered` 不是所有 fallback、所有继续运行、所有 no-op 的同义词，只有满足以下条件时才允许使用：

- 原始失败确实已经发生；
- 后续存在另一条成功路径；
- 且这条成功路径真正接住了原始失败影响。

当前 D 阶段正式认可的 recovered 场景是：

- renderer secondary init-failure fallback

若某次 `auto` 解析后的 backend 初始化失败，且最终不存在另一条可用成功路径，则：

- 必须直接保留并暴露原始 init failure
- 不得把这类失败改写成 recovered
- 不得伪造 `rendererFallbackApplied`、`rendererInitFailureRecovered` 或 renderer fallback degradation

以下场景不得标记为 recovered：

- listener error isolation
- cleanup fallback
- degraded / unsupported 下的 no-op
- 资源请求被取消、失效或简单重试但未形成独立成功接管路径

### 10.3 fallback 摘要最小上下文字段

所有 backend fallback / degradation 摘要都应尽量保留稳定上下文，至少应考虑以下字段：

- `selectionMode`
- `selectionReason`
- `fallbackApplied`
- `fallbackReason`
- `recoveredInitFailure`
- `failedBackend`
- `fallbackBackend`

若平台侧当前仍以统一 `kind = 'fallback'` 存储，也必须通过稳定上下文字段区分：

- 能力探测回退
- 初始化失败后已恢复的回退

### 10.4 去噪与去重原则

诊断去噪只能压缩“重复摘要”，不能吞掉真实生命周期事实。

- `recentEvents` 应优先保留真实发生次数与顺序。
- `recentDegradations` 可以对完全相同签名的连续摘要做去重。
- 如果 `context` 中的关键字段不同，例如 `selectionReason`、`recoveredInitFailure`、`failedBackend`、`fallbackBackend` 不同，则不得合并为同一条 degradation。

## 11. 诊断快照规范

SDK 应逐步支持输出统一诊断快照，用于问题排查。建议快照包含以下信息：

- SDK 版本
- 当前渲染后端
- 能力探测结果
- 场景摘要
- 已启用的 feature 列表
- 插件列表
- 最近事件列表
- 最近错误列表
- 最近降级记录
- 资源加载摘要
- 性能摘要
- 运行环境摘要

推荐接口示意：

```ts
const snapshot = engine.diagnostics.getSnapshot()
```

## 12. 环境与上下文采集规范

在不侵犯隐私与不过度采集的前提下，建议保留以下上下文：

- 浏览器类型与版本
- WebGL / WebGPU 能力结果
- 设备像素比
- 容器尺寸
- 当前 feature 配置
- 当前后端选择策略
- 目标资源类型与地址摘要

注意事项：

- 避免直接记录敏感业务数据
- 长文本或大对象应做截断或摘要化处理
- 原始异常对象不可直接无筛选地上报

## 13. 推荐首批错误码清单

建议第一阶段优先建立以下错误码：

### 13.1 Core

- `C3D-CORE-001`：目标容器不存在
- `C3D-CORE-002`：引擎重复初始化
- `C3D-CORE-003`：引擎已销毁后仍调用运行时能力

### 13.2 Config

- `C3D-CONFIG-001`：配置字段非法
- `C3D-CONFIG-002`：配置合并失败

### 13.3 Render

- `C3D-RENDER-001`：渲染器创建失败
- `C3D-RENDER-002`：渲染循环失败或运行中的上下文 / 设备丢失
- `C3D-RENDER-003`：渲染器尚未就绪
- `C3D-RENDER-004`：所需渲染后端不可用

运行时以 `packages/core/src/diagnostics/error-codes.ts` 的常量为准。`renderContextLost` / `renderLoopFailed` 会使当前引擎进入终止销毁；应用应在销毁完成后重建，不承诺原 GPU 资源自动恢复。Physics 停止或清理失败分别使用 `C3D-PHYSICS-013` / `C3D-PHYSICS-014`，记录错误的同时继续其余资源释放。

### 13.4 Asset

- `C3D-ASSET-001`：资源加载失败
- `C3D-ASSET-002`：资源解析失败
- `C3D-ASSET-003`：不支持的资源格式

### 13.5 Interaction

- `C3D-INTERACTION-001`：交互系统初始化失败
- `C3D-INTERACTION-002`：拾取目标非法或不可用

### 13.6 Plugin

- `C3D-PLUGIN-001`：插件注册失败
- `C3D-PLUGIN-002`：插件初始化失败
- `C3D-PLUGIN-003`：插件销毁失败

## 14. 对外暴露规范

### 14.1 业务侧能力

业务侧至少应能获取：

- 失败信息
- 是否已降级
- 当前是否可继续运行
- 推荐处理建议

### 14.2 平台侧能力

平台或诊断系统应能进一步获取：

- 错误码
- 原始模块来源
- 运行阶段
- feature 与后端状态
- 最近诊断事件

## 15. 测试与验收要求

以下内容应逐步纳入测试与验收：

- 错误码唯一性
- 错误对象结构完整性
- 关键失败路径是否输出标准化错误
- fallback 是否有明确事件与日志
- 诊断快照是否包含关键字段
- 业务侧消息是否可理解

## 16. 禁止事项

- 禁止关键失败只有裸字符串报错
- 禁止关键异常没有错误码
- 禁止自动降级但没有记录触发原因
- 禁止重要日志没有模块来源
- 禁止在公共路径长期保留零散调试输出
- 禁止把内部堆栈原样作为唯一业务提示

## 17. 实施建议

建议按以下顺序落地：

1. 定义标准错误对象与错误级别
2. 建立错误码枚举与命名规则
3. 收敛统一日志模块
4. 在核心初始化链路接入标准错误处理
5. 为后端探测与 fallback 增加诊断事件
6. 建立 `DiagnosticsManager`
7. 输出统一诊断快照接口

## 18. 结语

一个工业级 SDK 的诊断能力，不应等到线上复杂问题出现后才补齐。

`Cerebro3D-SDK` 的错误码、日志、降级记录与诊断快照，应从架构初期就作为正式能力设计和维护。
