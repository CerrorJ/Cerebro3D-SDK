# Cerebro3D-SDK

Language / 语言: [简体中文](./README.md) | English

`Cerebro3D-SDK` is an industrial-grade 3D SDK repository for product and platform engineering teams. Its goal is to evolve the current Three.js-based model viewing capability into a unified 3D foundation that is easy to integrate, stable at the API layer, internally extensible, rollout-friendly, degradable, observable, and diagnosable.

The project is organized as a monorepo. It currently contains the SDK core package and a playground application for core capability development, architectural evolution, and integration validation.

## Project Goals

This project is not intended to be a thin wrapper around Three.js. Instead, it aims to build an SDK that is better suited to business-facing engineering teams:

- For application developers who are not deeply familiar with Three.js
- With a unified facade and stable APIs
- With a modular internal architecture that can keep evolving
- With a long-term path toward both WebGL and WebGPU backends
- With built-in error codes, logging, diagnostics, and degradation mechanisms

## Current Status

The current version is `1.0.0-alpha.0`. Stages A–F and the first Stage G hardening
paths are implemented. Stable-release scope, remaining gates, and estimates are
tracked in the [release readiness plan (Chinese)](./docs/zh/stable-release-plan.md).
The package ships ESM JavaScript and TypeScript declarations, with isolated
tarball consumer checks in native TS and mounted Vue. The API/schema baseline,
real assets and animations, native WebGPU output, cleanup faults and browser
matrix now have dedicated checks. Physical-device coverage remains a separate
release condition.

The repository already supports a basic model-viewing flow, including:

- Scene initialization
- Renderer initialization
- Camera and orbit controls initialization
- Lighting initialization
- Model loading
- Automatic relighting and camera fitting after a model is added to the scene
- Render loop startup

The public `CerebroEngine` facade delegates to an internal kernel and capability managers. Passing the current browser smoke workflow includes expected capability blocks and does not certify a full stable release.

## Repository Structure

```text
.
├── apps/
│   └── playground/        # SDK integration validation and development demo
├── docs/                  # Architecture, planning, standards, and scaffolding docs
├── packages/
│   └── core/              # SDK core package
├── package.json
├── pnpm-lock.yaml
└── pnpm-workspace.yaml
```

The core source code currently lives mainly in:

- [packages/core/src/index.ts](./packages/core/src/index.ts)
- [packages/core/src/core](./packages/core/src/core)
- [packages/core/src/events/EventBus.ts](./packages/core/src/events/EventBus.ts)

## Quick Start

### Requirements

- Node.js `22.12+`
- pnpm `10.23.0`

### Install Dependencies

```bash
pnpm install --frozen-lockfile
```

### Start the Playground

```bash
pnpm dev
```

The playground uses the built SDK entry. After changing core source, run
`pnpm build:core` in another terminal to refresh the package artifacts.

### Build

Build the core package:

```bash
pnpm build:core
```

Build the playground:

```bash
pnpm build:app
```

Build everything:

```bash
pnpm build:all
```

Run the release engineering checks, optionally including six browser smoke suites:

```bash
pnpm check:release
pnpm check:release --browser
pnpm exec playwright install firefox webkit
pnpm check:release --full
pnpm check:stable
```

Browser checks require a local Chrome or Edge installation. Reports and the
candidate tarball are written to `artifacts/release/`.
The full command validates software first, then rejects stable approval when
physical XR, a second GPU/driver, remote CI or RC observation evidence is missing.

## Documentation Guide

If this is your first time entering the repository, the recommended reading order is:

- [English Docs Navigation](./docs/en/README.md)
- [中文文档导航](./docs/zh/README.md)

1. [docs/en/cerebro3d-task-plan.md](./docs/en/cerebro3d-task-plan.md)
2. [docs/en/cerebro3d-architecture-v2.md](./docs/en/cerebro3d-architecture-v2.md)
3. [docs/en/standards/cerebro3d-sdk-development-guidelines.md](./docs/en/standards/cerebro3d-sdk-development-guidelines.md)
4. [docs/en/standards/cerebro3d-coding-standards.md](./docs/en/standards/cerebro3d-coding-standards.md)
5. [docs/en/standards/cerebro3d-directory-template-guidelines.md](./docs/en/standards/cerebro3d-directory-template-guidelines.md)
6. [docs/en/standards/cerebro3d-error-diagnostics-guidelines.md](./docs/en/standards/cerebro3d-error-diagnostics-guidelines.md)
7. [docs/en/cerebro3d-phase-a-scaffold-checklist.md](./docs/en/cerebro3d-phase-a-scaffold-checklist.md)

Standards index:

- [docs/en/standards/README.md](./docs/en/standards/README.md)

Additional references:

- [docs/en/threejs-capability-roadmap.md](./docs/en/threejs-capability-roadmap.md)
- [docs/en/threejs-full-capability-checklist.md](./docs/en/threejs-full-capability-checklist.md)

## Design Principles

The project is currently aligned around the following directions:

- A unified external facade
- Modular internal assembly
- Productized abstractions first for high-level capabilities
- Advanced capabilities carried by features or plugins
- Low-level power exposed through controlled extension points
- Centralized logging, error codes, diagnostics, and degradation handling

This means business integrations should ultimately go through the unified engine entry rather than depending on internal manager details directly.

## Near-Term Focus

The priority is to freeze public API/schema contracts, validate real model and
decoder assets, harden lifecycle behavior, establish strict browser gates, and
complete external integration and RC observation. Advanced stable guarantees
also require real GPU and headset evidence.

For the concrete file-level execution checklist, see:

- [Stable-release readiness plan (Chinese)](./docs/zh/stable-release-plan.md)

## Development Suggestions

Before you start changing code, it is recommended to confirm:

- Whether the change matches the task plan
- Whether it follows the development and coding standards
- Whether it needs additional error codes, logs, or diagnostics
- Whether it impacts external API stability
- Whether scaffolding or directory structure should be updated first

## Notes

The repository is still evolving from a runnable demo into an industrial-grade SDK. That means parts of the directory structure, build pipeline, and code boundaries will continue to change. The standards documents were established first, and the codebase will converge toward them incrementally.
