# Cerebro3D-SDK 阶段 B 基础交互与资源层清单

## 1. 文档目的

本文档用于把阶段 B 的任务规划进一步收敛为可执行、可验收、可复盘的 checklist，帮助团队明确：

- 阶段 B 需要形成哪些最小业务闭环
- 当前哪些闭环已经落地
- 哪些能力只是骨架或依赖前置
- 接下来应该按什么顺序继续补深

本文档默认配合以下文档一起使用：

- [cerebro3d-task-plan.md](./cerebro3d-task-plan.md)
- [cerebro3d-phase-a-scaffold-checklist.md](./cerebro3d-phase-a-scaffold-checklist.md)
- [cerebro3d-standards-alignment-check.md](./cerebro3d-standards-alignment-check.md)
- [standards/cerebro3d-sdk-development-guidelines.md](./standards/cerebro3d-sdk-development-guidelines.md)

## 2. 阶段 B 目标复述

阶段 B 的目标不是继续堆底层 manager 数量，而是让 SDK 从“基础可跑内核”升级为“业务可直接接入的 Scene SDK 初版”。

这一阶段优先解决：

- 缺少统一拾取入口
- 缺少稳定选择状态
- 缺少统一材质覆盖语义
- 缺少基础纹理加载与复用能力
- 缺少环境入口
- 缺少资源缓存收口层

## 3. 当前阶段结论

结合当前实现，阶段 B 可以定义为：

- 多项核心能力已经完成最小闭环
- 对外接入已经统一走稳定 facade
- 但各能力仍停留在“基础版”，距离完整业务层语义还有差距

当前阶段 B 状态建议口径：

- `InteractionManager`：已完成最小闭环
- `SelectionManager`：已完成最小闭环
- `MaterialManager`：已完成最小闭环
- `TextureManager`：已完成增强版最小闭环
- `EnvironmentManager`：已完成最小闭环
- `AssetCacheManager`：已完成最小骨架

## 4. 推荐落地顺序

阶段 B 后续补深建议按以下顺序推进：

1. 继续补强 `AssetCacheManager` 资源策略，夯实缓存边界
2. 补深 `MaterialManager` / `TextureManager` 的业务语义能力
3. 将 `EnvironmentManager` 从背景色推进到环境贴图语义
4. 在交互与选择之上继续扩展更稳定的视觉联动

原因是：

- 资源缓存不稳，后续纹理、环境、动画等能力会反复重复加载
- 材质与纹理层是视觉增强层的前置依赖
- 环境能力继续深入时，会直接影响后续阴影与后处理表现

## 5. 核心模块清单

### 5.1 `InteractionManager`

职责：

- 统一承接 pointer 事件
- 管理拾取与命中对象归一
- 对外输出稳定交互快照

当前已完成：

- `click / hover / dblclick`
- `pointerleave` 自动清空 hover
- helper / light 子树过滤
- 子 mesh 命中向稳定目标归一
- `objectHovered / objectClicked / objectDoubleClicked` 事件

后续待补：

- 命中过滤策略配置化
- pointer capture / drag 语义
- 交互分组、层级和业务 tag 策略

### 5.2 `SelectionManager`

职责：

- 维护当前选中对象状态
- 承接单选清空等基础选择语义
- 为高亮、变换、材质等后续能力提供选择依赖

当前已完成：

- 单选
- 清空选择
- 当前选中快照读取
- `selectionChanged` 事件
- 重复选择去重

后续待补：

- 多选
- 框选
- 选择来源元数据
- 选区策略与排他规则

### 5.3 `MaterialManager`

职责：

- 提供稳定材质覆盖语义
- 隔离业务覆盖与高亮覆盖作用域
- 恢复原始材质并负责临时材质释放

当前已完成：

- 按名称 / 当前选择应用颜色覆盖
- 按名称 / 当前选择切换线框
- 手动覆盖清理与全部清理
- `manual / highlight:hover / highlight:selection` 作用域分离

后续待补：

- 材质工厂
- 批量应用策略
- 更多材质属性与贴图通道
- 更丰富的材质恢复与冲突策略

### 5.4 `TextureManager`

职责：

- 提供基础纹理加载、应用与清理
- 将纹理覆盖收口为独立作用域
- 与材质覆盖、高亮覆盖解耦

当前已完成：

- URL 颜色 / 法线 / 粗糙度 / 金属度贴图加载
- 按名称 / 当前选择应用多通道贴图
- 单通道清理与整对象清理
- 纹理清理与全部清理
- 纹理覆盖与材质覆盖并存
- 最小纹理缓存复用
- 相同 URL 在不同贴图通道间按通道隔离缓存
- 多贴图通道状态快照与稳定 facade 语义

后续待补：

- 采样参数配置
- 更完整的贴图生命周期与释放策略
- 更多高级贴图语义与批量策略

### 5.5 `EnvironmentManager`

职责：

- 承接场景环境入口
- 将环境语义从 `SceneManager` 中拆出
- 为 HDRI / environment map / PMREM 留出扩展边界

当前已完成：

- 背景色状态读取
- 背景色切换
- 背景清空
- 背景贴图加载
- 环境贴图加载
- 背景 / 环境强度调节
- 背景 / 环境水平旋转语义
- `background / environment` 分离
- PMREM 预过滤接入
- 环境资源缓存复用

后续待补：

- 更完整的 HDRI 资产接入与内置示例资源
- 环境强度、旋转等更丰富语义
- 更细的缓存治理与资源策略

### 5.6 `AssetCacheManager`

职责：

- 统一 URL 级资源缓存语义
- 为纹理与远程模型提供共享缓存层
- 为后续资源复用、引用计数和释放策略提供基础

当前已完成：

- URL 缓存
- 引用计数雏形
- 相同 URL 资源结果复用
- 失败资源记录与重试后清理
- 已接入纹理与远程模型路径

后续待补：

- 缓存驱逐策略
- 更完整的引用来源跟踪
- 失败缓存和重试语义
- 与环境、动画、后处理资源的统一缓存收口

## 6. 当前完成矩阵

| 能力项 | 当前状态 | 当前结论 |
| --- | --- | --- |
| B1 InteractionManager | 已完成最小闭环 | 可稳定提供 hover / click / dblclick 交互快照 |
| B2 SelectionManager | 已完成最小闭环 | 已具备单选、清空和事件通知 |
| B3 MaterialManager | 已完成最小闭环 | 已具备基础颜色 / 线框覆盖与作用域叠加 |
| B3 TextureManager | 已完成增强版最小闭环 | 已具备颜色 / 法线 / 粗糙度 / 金属度贴图加载、单通道清理与按通道缓存 |
| B4 EnvironmentManager | 已完成增强版最小闭环 | 已支持背景色、背景贴图、环境贴图、强度、水平旋转、PMREM 与缓存复用 |
| B5 AssetCacheManager | 已完成增强版最小骨架 | 已支持 URL 缓存、引用计数、失败记录与基础重试语义，但策略仍较轻量 |

## 7. 当前验收标准

阶段 B 当前轮次建议以“最小闭环验收”口径判断，至少满足：

- playground 中可点击对象并得到稳定对象快照
- 业务侧可读取当前选中对象并清空选择
- 业务侧可对对象应用基础材质覆盖
- 业务侧可对对象应用稳定多纹理通道贴图
- 业务侧可单独清理某个纹理通道而不影响其他通道
- 背景环境入口已通过独立 facade 暴露
- 重复 URL 资源请求已开始命中统一缓存

## 8. 未完成项清单

以下内容当前仍不应视为阶段 B 已完成：

- 多选、框选、复杂交互组合语义
- 材质工厂与复杂材质策略
- 贴图采样参数、批量覆盖与更丰富的高级贴图语义
- 更完整的 HDRI 资产语义与内置资源
- 更系统的资源缓存治理

## 9. 开发约束

- 不回退到旧的平铺兼容 API
- 继续坚持 facade-only 对外接入
- 不直接向业务侧暴露 Three.js 原始对象作为主接口
- 新增能力优先做最小闭环，再补深，不做一次性过度设计
- 所有阶段 B 增补都应继续保证 playground 与现有单测可运行

## 10. 结语

阶段 B 当前已经不是“未开始”，而是“最小闭环已形成、需要继续补深”的状态。

后续推进重点不再是从零搭骨架，而是围绕已有交互、选择、材质、纹理、环境、缓存能力继续提升业务语义和稳定性。
