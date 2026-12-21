# MRP Documentation

MRP documentation is organized by purpose:

Documents use `YYYY-MM-DD-` creation-date prefixes for chronological directory sorting.
Cross-component feature directories carry the prefix instead of their `README.md` files.
Documentation indexes keep their conventional `README.md` names. Existing records use
their earliest creation date available in Git history; new, uncommitted records use their
local creation date. Date prefixes do not change when documents are updated.

| Directory                          | Contents                                                 |
| ---------------------------------- | -------------------------------------------------------- |
| [`architecture/`](./architecture/) | Protocol, component boundaries, and cross-feature design |
| [`features/`](./features/)         | Implemented and deferred feature records                 |
| [`setup/`](./setup/)               | Integration and deployment procedures                    |
| [`planning/`](./planning/)         | Roadmaps and milestone sequencing                        |
| [`reference/`](./reference/)       | Historical context and supporting reference              |

## Start Here

- [Local quick start](./setup/2026-11-12-quick-start.md)
- [GitHub Copilot Play acceptance](./setup/2026-12-21-github-copilot-play-acceptance.md)
- [MRP protocol specification v0.2](./architecture/2026-11-30-mrp-spec-v0.2.md)
- [Component map and automation-to-rendering flow](./architecture/2026-11-12-component-map-and-automation-flow.md)
- [MCP and MRP boundary](./architecture/2026-11-12-mcp-and-mrp.md)
- [Automation adapter and managed configuration](./architecture/2026-12-16-automation-adapter-and-managed-configuration.md)
- [Multi-platform consumer architecture](./architecture/2026-12-15-multi-platform-consumer-architecture.md)
- [Boardstate and A2UI gap map](./architecture/2026-12-09-boardstate-a2ui-gap-map.md)
- [Automation artifacts and personal task state (historical overlay baseline)](./architecture/2026-11-12-automation-artifacts-and-personal-task-state.md)
- [Attention Scheduler (current design; working name)](./architecture/2026-11-23-attention-context-scheduler.md)
- [Attention Scheduler roadmap (model-free-first proposal)](./planning/2026-11-26-attention-scheduler-roadmap.md)
- [Generated canvas extensions and MRP](./architecture/2026-11-12-generated-canvas-extensions-and-mrp.md)
- [Simplified scene and composite element model](./architecture/2026-11-30-simplified-scene-and-composite-element-model.md)
- [Automation integration and initial agent setup](./setup/2026-11-12-automation-integration-guide.md)
- [Road map](./planning/2026-11-12-road-map.md)
- [Feature documentation index](./features/README.md)
- [Local automation MCP flow](./features/cross-component/2026-11-12-local-automation-mcp-flow/)
- [Consumer app profiles](./features/cross-component/2026-11-12-consumer-app-profiles/)
- [Personal task queue (historical overlay baseline)](./features/cross-component/2026-11-12-personal-task-queue/)
- [Producer-authoritative interactions](./features/cross-component/2026-11-12-producer-authoritative-interactions/)
- [Minimal lifecycle slice](./features/cross-component/2026-11-12-minimal-lifecycle-slice/)
- [Simplified multi-scene protocol](./features/cross-component/2026-11-30-simplified-multi-scene-protocol/)
