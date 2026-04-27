# Cerebro3D-SDK 标准文档导航

语言 / Language: 简体中文 | [English](../../en/standards/README.md)

`docs/zh/standards/` 用于集中存放 `Cerebro3D-SDK` 的中文规范、标准和执行约束文档。

如果你要参与 SDK 设计、开发、评审或重构，建议优先从这里开始阅读。

如果你想看“标准与当前实现是否已经对齐”，请同时阅读：

- [../cerebro3d-standards-alignment-check.md](../cerebro3d-standards-alignment-check.md)

## 文档列表

### 1. 开发规范

- [cerebro3d-sdk-development-guidelines.md](./cerebro3d-sdk-development-guidelines.md)

适合了解：

- SDK 的产品定位
- 对外门面与对内模块化原则
- API 设计边界
- feature / plugin / escape hatch 的定位
- 生命周期、配置、兼容性和评审要求
- 双后端 lifecycle state machine 与 fallback 契约

### 2. 编码规范

- [cerebro3d-coding-standards.md](./cerebro3d-coding-standards.md)

适合了解：

- TypeScript 编码要求
- 命名、目录、导入和类职责规范
- 状态管理、注释、异步和错误处理写法
- Markdown 链接规范

### 3. 目录与模板规范

- [cerebro3d-directory-template-guidelines.md](./cerebro3d-directory-template-guidelines.md)

适合了解：

- 目录应该如何分层
- 新文件应该放在哪
- `Manager`、`Feature`、`types.ts`、`plugin` 等骨架模板

### 4. 错误码与诊断规范

- [cerebro3d-error-diagnostics-guidelines.md](./cerebro3d-error-diagnostics-guidelines.md)

适合了解：

- 错误码格式
- 标准错误对象
- 日志字段
- 诊断事件、降级记录和诊断快照
- `recentEvents / recentErrors / recentDegradations` 的职责边界
- recovered failure 的适用范围与摘要字段约束
- unrecovered init failure 不得被伪造为 fallback / recovered diagnostics

## 推荐阅读顺序

建议按下面顺序阅读：

1. [cerebro3d-sdk-development-guidelines.md](./cerebro3d-sdk-development-guidelines.md)
2. [cerebro3d-coding-standards.md](./cerebro3d-coding-standards.md)
3. [cerebro3d-directory-template-guidelines.md](./cerebro3d-directory-template-guidelines.md)
4. [cerebro3d-error-diagnostics-guidelines.md](./cerebro3d-error-diagnostics-guidelines.md)

## 相关文档

- [../cerebro3d-task-plan.md](../cerebro3d-task-plan.md)
- [../cerebro3d-phase-a-scaffold-checklist.md](../cerebro3d-phase-a-scaffold-checklist.md)
- [../cerebro3d-architecture-v2.md](../cerebro3d-architecture-v2.md)
- [../../en/README.md](../../en/README.md)
- [../../zh/README.md](../../zh/README.md)

## 使用建议

- 讨论架构前，先看开发规范
- 开始写代码前，先看编码规范和目录模板规范
- 涉及错误处理、日志、降级和定位时，先看错误码与诊断规范
