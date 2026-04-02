# Cerebro3D-SDK Task Plan

Language / 语言: [简体中文](../zh/cerebro3d-task-plan.md) | English

This document is the English mirror of the current task-planning document. It summarizes the same delivery direction as the Chinese source and keeps the stage structure aligned so the team can switch languages without losing context.

## Goals

- Evolve the project from a basic model viewer into an industrial-grade SDK
- Keep integration simple for application teams
- Maintain stable, semantic APIs while allowing internal architectural evolution
- Build in observability, diagnostics, gradual rollout, and fallback support

## Current Codebase Snapshot

- The project already has a `CerebroEngine` facade and foundational managers
- The main flow from scene setup to model loading and rendering is already connected
- The current implementation still has heavy responsibilities concentrated in a few modules
- Typed events, configuration convergence, object/transform layers, and async-ready backend evolution are key next steps

## Stage Breakdown

1. Stage A focuses on architectural convergence: configuration, typed events, render responsibilities, controls decoupling, and scene graph basics.
2. Stage B introduces foundational interaction and asset-layer capabilities.
3. Stage C adds richer visual and business-facing enhancement modules.
4. Stage D evolves the runtime from WebGL-only to dual WebGL and WebGPU backends.
5. Stage E extends into advanced platform and graphics capabilities such as TSL, compute, XR, and physics.

## Reading Tips

- Start here if you want to understand what should be built first
- Pair this document with the architecture document and standards guide
- Use the Chinese source when you need the most detailed rule-by-rule wording

## Related Documents

- [cerebro3d-architecture-v2.md](./cerebro3d-architecture-v2.md)
- [cerebro3d-phase-a-scaffold-checklist.md](./cerebro3d-phase-a-scaffold-checklist.md)
- [standards/README.md](./standards/README.md)
- [threejs-capability-roadmap.md](./threejs-capability-roadmap.md)
- [threejs-full-capability-checklist.md](./threejs-full-capability-checklist.md)
