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

当前版本为 `1.0.0-alpha.0`。阶段 A–F 的主线和阶段 G 的首轮 hardening 已建立，正在推进稳定版发布验收。发布范围、剩余阻塞、验收条件与工期见 [稳定版发布计划](./docs/zh/stable-release-plan.md)。

当前基础流程包括：

- 初始化场景
- 按策略初始化渲染后端
- 初始化相机与轨道控制
- 初始化灯光
- 加载模型
- 模型加入场景后自动调光和自动聚焦
- 启动渲染循环

当前 `packages/core` 已具备以下阶段性成果：

- 阶段 A：基础架构收敛已完成
- 阶段 B：交互、选择、材质、纹理、环境、资源缓存已形成最小闭环
- 阶段 C：时间、动画、阴影、后处理、高亮、Gizmo 已形成最小闭环
- 阶段 D：双后端、fallback、能力矩阵与诊断契约
- 阶段 E / F：业务门面、场景快照、测量/标注/覆盖层与 provider alpha 路径
- 阶段 G：Physics / Compute / TSL / PostFX / XR 的首轮 hardening 与六路浏览器 smoke

核心包已构建为 ESM JavaScript 与 TypeScript 声明，使用真实 tarball 在原生 TS 与 Vue 中验证。已补 API/schema 基线、真实格式/压缩资源、复杂动画/PBR、原生 WebGPU 像素验证、生命周期清理与跨浏览器回归。`pnpm check:release --full` 执行完整软件矩阵；`pnpm check:stable` 独立检查全量发布条件。默认 alpha smoke 的预期阻塞不能替代稳定门禁。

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
- [packages/core/src/core](./packages/core/src/core)
- [packages/core/src/events/EventBus.ts](./packages/core/src/events/EventBus.ts)

## 快速开始

### 环境要求

- Node.js `22.12+`
- pnpm `10.23.0`

### 安装依赖

```bash
pnpm install --frozen-lockfile
```

### 启动 playground

```bash
pnpm dev
```

playground 使用构建后的 SDK 包入口。修改核心源码后，另开终端运行 `pnpm build:core` 更新产物。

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

发布工程验证（依赖审计、核心回归、安装包外部接入、应用构建）：

```bash
pnpm check:release
pnpm check:release --browser
pnpm exec playwright install firefox webkit
pnpm check:release --full
pnpm check:stable
```

第二条命令还执行六路真实浏览器 smoke，需要本机安装 Chrome 或 Edge。报告与候选 `.tgz` 保存在 `artifacts/release/`，稳定版剩余门禁见发布计划。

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

当前优先推进公开 API/schema 冻结、真实模型与压缩资源、生命周期稳定性、严格浏览器门禁、外部接入与 RC 验证。高级能力稳定承诺需要真实 GPU/头显证据。

完整规划见：

- [稳定版发布差距与执行计划](./docs/zh/stable-release-plan.md)
- [docs/zh/cerebro3d-task-plan.md](./docs/zh/cerebro3d-task-plan.md)
- [docs/zh/cerebro3d-standards-alignment-check.md](./docs/zh/cerebro3d-standards-alignment-check.md)
## 开发建议

在开始改代码前，建议先确认：

- 当前变更是否符合任务规划
- 是否遵循开发规范和编码规范
- 是否需要补充错误码、日志或诊断信息
- 是否会影响对外 API 稳定性
- 是否应先更新脚手架和目录结构

## 说明

当前仓库仍处于从“可跑 demo”走向“工业级 SDK” 的演进过程中，因此部分目录结构、构建链路和代码边界仍会持续调整。规范文档已经优先建立，后续代码会按规划逐步收敛。


