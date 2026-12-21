# Feature Documentation

Feature records are organized by ownership shape rather than kept as a flat list.

## Structure

```text
docs/features/
  components/
    <component-name>/
      YYYY-MM-DD-<feature-name>.md
  cross-component/
    YYYY-MM-DD-<feature-name>/
      README.md
      <component-name>/
        README.md
```

A component-owned feature has one durable record under `components/<component-name>/`.
A cross-component feature has a global `README.md` for shared behavior and one component
README for each implementation owner. Component names match workspace directories without
the package scope, such as `mrp-core`, `mrp-relay`, `mrp-mcp-service`,
`mrp-app-manager-mcp-service`, `github-copilot`, `electron-sdk`, and
`desktop-app`.

Date prefixes use the document's creation date in `YYYY-MM-DD` format and remain stable
when content changes. Cross-component features date the shared feature directory, keeping
global and component `README.md` entry points unchanged.

## Cross-Component Features

| Feature                                                                                                  | Participating components                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Consumer app profiles and guided setup](./cross-component/2026-11-12-consumer-app-profiles/)            | `mrp-app-manager`, `mrp-app-manager-mcp-service`, `mrp-automation-adapter`, `mrp-credential-store`, `github-copilot`, `mrp-mcp-service`, `mrp-core`, `mrp-relay`, `electron-sdk`, `desktop-app` |
| [Consumer-local dashboard layout](./cross-component/2026-11-12-consumer-local-dashboard-layout/)         | `electron-sdk`, `desktop-app`                                                                                                                                                                   |
| [Durable pending fragment refresh](./cross-component/2026-12-16-durable-pending-fragment-refresh/)       | `mrp-mcp-service`, `mrp-producer-sdk`, `mrp-relay`, `electron-sdk`                                                                                                                              |
| [Fragment lifecycle grace policy](./cross-component/2026-11-12-grace-policy/)                            | `mrp-core`, `mrp-relay`                                                                                                                                                                         |
| [Local automation MCP flow](./cross-component/2026-11-12-local-automation-mcp-flow/)                     | `mrp-mcp-service`, `mrp-producer-sdk`, `mrp-relay`, `electron-sdk`, `mrp-app-manager-mcp-service`                                                                                               |
| [KPI summary widget](./cross-component/2026-11-12-kpi-summary-widget/)                                   | `mrp-core`, `electron-sdk`                                                                                                                                                                      |
| [Line charts and table row details](./cross-component/2026-12-21-line-charts-and-table-details/)         | `mrp-core`, `electron-sdk`                                                                                                                                                                      |
| [Metric group widget](./cross-component/2026-11-12-metric-group-widget/)                                 | `mrp-core`, `electron-sdk`                                                                                                                                                                      |
| [Minimal fragment lifecycle slice](./cross-component/2026-11-12-minimal-lifecycle-slice/)                | `mrp-core`, `mrp-relay`, `electron-sdk`, `desktop-app`                                                                                                                                          |
| [Personal task queue (historical overlay baseline)](./cross-component/2026-11-12-personal-task-queue/)   | `electron-sdk`, `desktop-app`; baseline external source/orchestrator automations, not current scheduler ownership                                                                               |
| [Producer-authoritative interactions](./cross-component/2026-11-12-producer-authoritative-interactions/) | `mrp-core`, `mrp-automation-adapter`, `github-copilot`, `mrp-relay`, `mrp-producer-sdk`, `electron-sdk`                                                                                         |
| [Renderer SDK and Desktop app separation](./cross-component/2026-11-12-renderer-sdk-and-desktop-app/)    | `electron-sdk`, `desktop-app`                                                                                                                                                                   |
| [Semantic alert emphasis](./cross-component/2026-12-16-semantic-alert-emphasis/)                         | `mrp-core`, `electron-sdk`                                                                                                                                                                      |
| [Simplified multi-scene protocol](./cross-component/2026-11-30-simplified-multi-scene-protocol/)         | `mrp-core`, `mrp-relay`, `mrp-producer-sdk`, `mrp-mcp-service`, `electron-sdk`, `desktop-app`                                                                                                   |

Related cross-feature proposal:
[Attention Scheduler](../architecture/2026-11-23-attention-context-scheduler.md) (working name)
defines the current direction: optional first-party monorepo module, initially model-free,
durable scheduling overrides, scoped completion, task context/resume briefs/Sources, and
one deterministic MRP presenter. It supersedes the historical private-overlay authority
split for scheduled work; no scheduler implementation or final workspace/API is claimed.
Owner records retain that separate baseline explicitly until scheduler implementation
contracts are assigned, rather than implying the consumer owns scheduler task state.
The [scheduler application roadmap](../planning/2026-11-26-attention-scheduler-roadmap.md)
adds the model-free-first monorepo direction and its dependencies on generic MRP capabilities.

## Component-Owned Features

| Component      | Feature                                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `electron-sdk` | [External link routing](./components/electron-sdk/2026-12-07-external-link-routing.md)                                       |
| `electron-sdk` | [Fragment navigation and update attention](./components/electron-sdk/2026-12-14-fragment-navigation-and-update-attention.md) |
| `electron-sdk` | [Sortable tables](./components/electron-sdk/2026-12-16-sortable-tables.md)                                                   |
| `electron-sdk` | [Consumer-local color mode](./components/electron-sdk/2026-12-21-local-color-mode.md)                                      |
| `electron-sdk` | [Dismissible warning banners](./components/electron-sdk/2026-12-21-dismissible-warning-banners.md)                          |
| `mrp-relay`    | [Durable relay storage](./components/mrp-relay/2026-11-12-durable-relay-storage.md)                                          |
| `mrp-relay`    | [Scoped producer credentials](./components/mrp-relay/2026-12-09-scoped-producer-credentials.md)                              |

## Authoring Requirements

Every global and component record states status, ownership, behavior, implemented and deferred
scope, architecture and safety decisions, configuration, validation, and follow-up work.
Cross-component global records define contracts and end-to-end behavior; component records
define only that component's responsibilities, implementation, dependencies, and validation.

Use the project skill at
`.github/skills/organize-feature-documentation/SKILL.md` when adding or materially changing a
feature record.
