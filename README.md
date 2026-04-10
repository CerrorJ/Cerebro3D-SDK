# Cerebro3D-SDK

语言 / Language: 简体中文 | [English](./README.en.md)

`Cerebro3D-SDK` 是一个面向业务研发团队的工业级 3D SDK 仓库，目标是把当前基于 Three.js 的模型浏览能力，逐步演进为一个接入简单、API 稳定、内部可演进、可灰度、可降级、可观测、可诊断的统一 3D 能力底座。

当前项目以 monorepo 形式组织，包含 SDK 核心包与 playground，用于承载核心能力开发、架构演进和接入验证。

## 项目目标

本项目不是单纯把 Three.js 原样封装一层，而是希望构建一个更适合业务团队使用的 SDK：

- 面向不擅长 Three.js 的业务开发者
- 提供统一门面和稳定 API
- 内部采用模块化架构，支持持续扩展
- 逐步支持 WebGL 与 WebGPU 双后端
- 具备错误码、日志、诊断和降级能力

## 当前状态

当前仓库已经具备基础模型浏览链路，核心流程包括：

- 初始化场景
- 初始化渲染器
- 初始化相机与轨道控制
- 初始化灯光
- 加载模型
- 模型加入场景后自动调光和自动聚焦
- 启动渲染循环

当前 `packages/core` 仍处于架构演进早期，主要实现集中在单一入口与基础 manager 中，后续会逐步向模块化、类型化、可诊断的工业级 SDK 架构收敛。

## 仓库结构

```text
.
├── apps/
│   └── playground/        # SDK 接入验证与开发演示
├── docs/                  # 架构、规划、规范与脚手架文档
├── packages/
│   └── core/              # SDK 核心包
├── package.json
├── pnpm-lock.yaml
└── pnpm-workspace.yaml
```

当前核心源码主要位于：

- [packages/core/src/index.ts](./packages/core/src/index.ts)
- [packages/core/src/managers](./packages/core/src/managers)
- [packages/core/src/events/EventBus.ts](./packages/core/src/events/EventBus.ts)

## 快速开始

### 环境要求

- Node.js
- pnpm `10.x`

### 安装依赖

```bash
pnpm install
```

### 启动 playground

```bash
pnpm dev
```

### 构建

构建核心包：

```bash
pnpm build:core
```

构建 playground：

```bash
pnpm build:app
```

构建全部：

```bash
pnpm build:all
```

## 文档导航

如果你是第一次进入这个仓库，推荐按下面顺序阅读：

- [中文文档导航](./docs/zh/README.md)
- [English Docs Navigation](./docs/en/README.md)

1. [docs/zh/cerebro3d-task-plan.md](./docs/zh/cerebro3d-task-plan.md)
2. [docs/zh/cerebro3d-architecture-v2.md](./docs/zh/cerebro3d-architecture-v2.md)
3. [docs/zh/cerebro3d-technical-handoff.md](./docs/zh/cerebro3d-technical-handoff.md)
4. [docs/zh/standards/cerebro3d-sdk-development-guidelines.md](./docs/zh/standards/cerebro3d-sdk-development-guidelines.md)
5. [docs/zh/standards/cerebro3d-coding-standards.md](./docs/zh/standards/cerebro3d-coding-standards.md)
6. [docs/zh/standards/cerebro3d-directory-template-guidelines.md](./docs/zh/standards/cerebro3d-directory-template-guidelines.md)
7. [docs/zh/standards/cerebro3d-error-diagnostics-guidelines.md](./docs/zh/standards/cerebro3d-error-diagnostics-guidelines.md)
8. [docs/zh/cerebro3d-phase-a-scaffold-checklist.md](./docs/zh/cerebro3d-phase-a-scaffold-checklist.md)

规范目录导航：

- [docs/zh/standards/README.md](./docs/zh/standards/README.md)
- [docs/en/standards/README.md](./docs/en/standards/README.md)

补充参考：

- [docs/zh/threejs-capability-roadmap.md](./docs/zh/threejs-capability-roadmap.md)
- [docs/zh/threejs-full-capability-checklist.md](./docs/zh/threejs-full-capability-checklist.md)

## 设计原则

当前项目已经明确采用以下方向：

- 对外统一门面
- 对内模块化装配
- 高层能力优先产品化封装
- 高级能力通过 feature 或 plugin 承接
- 底层能力通过受控扩展口暴露
- 日志、错误码、诊断和降级能力统一收口

这意味着业务侧未来应尽量通过统一引擎入口接入，而不是直接依赖内部 manager 细节。

## 近期重点

当前近期重点是推进阶段 A 的基础架构收敛，包括：

- `ConfigManager`
- 类型化事件系统
- 生命周期管理
- `CameraManager` 与 `ControlsManager` 解耦
- 渲染循环与视口管理拆分
- `ObjectManager` / `TransformManager` / `BoundsManager`
- 诊断与错误码基础设施

具体文件级落地清单见：

- [docs/zh/cerebro3d-phase-a-scaffold-checklist.md](./docs/zh/cerebro3d-phase-a-scaffold-checklist.md)

## 开发建议

在开始改代码前，建议先确认：

- 当前变更是否符合任务规划
- 是否遵循开发规范和编码规范
- 是否需要补充错误码、日志或诊断信息
- 是否会影响对外 API 稳定性
- 是否应先更新脚手架和目录结构

## 说明

当前仓库仍处于从“可跑 demo”走向“工业级 SDK” 的演进过程中，因此部分目录结构、构建链路和代码边界仍会持续调整。规范文档已经优先建立，后续代码会按规划逐步收敛。
