# Cerebro3D-SDK Standards Guide

Language / 语言: [简体中文](../../zh/standards/README.md) | English

`docs/en/standards/` groups the English mirror for the standards, rules, and implementation constraints of `Cerebro3D-SDK`.

If you are participating in SDK design, development, review, or refactoring, this is the best entry point.

If you want to verify whether the standards align with the current implementation, read this together with:

- [../cerebro3d-standards-alignment-check.md](../cerebro3d-standards-alignment-check.md)

## Document List

### 1. Development Guidelines

- [cerebro3d-sdk-development-guidelines.md](./cerebro3d-sdk-development-guidelines.md)

Topics covered:

- Product positioning for the SDK
- Unified facade and internal modularization principles
- API boundary design
- The roles of features, plugins, and escape hatches
- Lifecycle, configuration, compatibility, and review requirements

### 2. Coding Standards

- [cerebro3d-coding-standards.md](./cerebro3d-coding-standards.md)

Topics covered:

- TypeScript coding requirements
- Naming, directory, import, and class-responsibility rules
- Preferred patterns for state, comments, async flows, and error handling
- Markdown linking rules

### 3. Directory and Template Standards

- [cerebro3d-directory-template-guidelines.md](./cerebro3d-directory-template-guidelines.md)

Topics covered:

- How the directory structure should be layered
- Where new files should be placed
- Templates for `Manager`, `Feature`, `types.ts`, `plugin`, and similar building blocks

### 4. Error Code and Diagnostics Standards

- [cerebro3d-error-diagnostics-guidelines.md](./cerebro3d-error-diagnostics-guidelines.md)

Topics covered:

- Error-code formats
- Standard error objects
- Logging fields
- Diagnostic events, degradation records, and diagnostic snapshots

## Recommended Reading Order

1. [cerebro3d-sdk-development-guidelines.md](./cerebro3d-sdk-development-guidelines.md)
2. [cerebro3d-coding-standards.md](./cerebro3d-coding-standards.md)
3. [cerebro3d-directory-template-guidelines.md](./cerebro3d-directory-template-guidelines.md)
4. [cerebro3d-error-diagnostics-guidelines.md](./cerebro3d-error-diagnostics-guidelines.md)

## Related Documents

- [../cerebro3d-task-plan.md](../cerebro3d-task-plan.md)
- [../cerebro3d-phase-a-scaffold-checklist.md](../cerebro3d-phase-a-scaffold-checklist.md)
- [../cerebro3d-architecture-v2.md](../cerebro3d-architecture-v2.md)
- [../../../README.en.md](../../../README.en.md)
- [../../../README.md](../../../README.md)
- [../../zh/standards/README.md](../../zh/standards/README.md)
