# Cerebro3D-SDK Architecture Design V2

Language / 语言: [简体中文](../zh/cerebro3d-architecture-v2.md) | English

This document mirrors the V2 architecture direction for `Cerebro3D-SDK`. It captures the same strategic intent as the Chinese source while presenting the structure in English for cross-language collaboration.

## Core Direction

- The SDK must evolve from a WebGL-only viewer foundation into a dual-backend SDK that supports both WebGL and WebGPU
- The migration should be incremental instead of a full rewrite
- Public-facing APIs should remain as stable as possible during the transition
- Backend-specific capabilities should be isolated behind clear abstractions

## Main Architectural Concerns

- `RendererManager` is currently tightly coupled to WebGL
- Camera and controls responsibilities should be separated
- The event system needs strong typing
- Capability detection and fallback paths should become first-class architectural concerns
- Material and effect APIs should express intent, not backend-specific implementation details

## Target Structure

The target architecture centers around a unified `CerebroEngine`, an `EngineKernel`, typed events, lifecycle/configuration managers, render backend abstraction, scene graph services, asset and interaction layers, and diagnostics infrastructure.

The WebGPU branch should extend the shared backend system with dedicated managers for TSL, compute, GPU buffers, GPU textures, and WebGPU post-processing.

## Design Principles

- Keep the core layer backend-agnostic
- Preserve a unified external facade for product teams
- Make engine startup asynchronous so WebGPU can be supported naturally
- Expose advanced features through capability-aware APIs
- Separate business intent from backend implementation

## Related Documents

- [cerebro3d-task-plan.md](./cerebro3d-task-plan.md)
- [threejs-capability-roadmap.md](./threejs-capability-roadmap.md)
- [threejs-full-capability-checklist.md](./threejs-full-capability-checklist.md)
- [standards/cerebro3d-sdk-development-guidelines.md](./standards/cerebro3d-sdk-development-guidelines.md)
