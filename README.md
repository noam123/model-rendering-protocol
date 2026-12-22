# Model Rendering Protocol

## Give your workflows a face.

**Many sources. One app. Your way.**

Your agents, automations, and services do useful work. MRP gives their results a shared
home: an app that stays up to date without making you dig through separate conversations
and reports.

Connect independent sources to the same dashboard. Keep an overview of what matters,
open a detail scene when you need more, and arrange the view around how you work.
Keep your existing workflows and reports; add a face to their output.

[![Concept animation: independent agent workflows and services publish through MRP into one dashboard. Web apps and React/Angular embedding are marked as planned.](./docs/assets/workflows-to-one-app.gif)](./docs/assets/workflows-to-one-app.mp4)

[Watch the MP4](./docs/assets/workflows-to-one-app.mp4) ·
[Animated HTML source](./docs/assets/workflows-to-one-app.html)

_Concept illustration with sample data, not a live product recording. Client names illustrate
possible MCP-capable hosts, not verified integrations. The reference setup uses GitHub
Copilot and MRP Desktop._

## One place for work from many places

A summary from one workflow. Research from another. A service report from your own script.
Each source owns its content; MRP brings their UI fragments together without requiring a
single agent to coordinate them.

| Connect your sources                                                                    | Choose their destination                                                                                                                           |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Agent workflows** publish through the MRP MCP tool.                                   | **Use MRP Desktop today:** create an app profile with your scenes and appearance.                                                                  |
| **Scripts and services** publish through the TypeScript producer SDK or relay HTTP API. | **Build your own desktop app today:** use the Electron SDK and own the branding and packaging.                                                     |
| **Existing automations** add MRP as another output, using data they already collect.    | **Web apps and embedded components are planned:** standalone web rendering and integration into existing React/Angular apps are not supported yet. |

MRP is designed to be model-, agent-, application-, and data-source-agnostic. A source must
publish MRP fragments through a supported interface; MRP does not automatically connect to
arbitrary tools or collect their data.

## Main Features

- **Multi-producer composition**: independent automations publish fragments into shared,
  app-scoped scenes without replacing each other's content.
- **Retained UI state**: the relay persists the latest valid fragment and restores composed
  scenes after restart.
- **Safe ownership boundaries**: producer credentials are scoped so each producer can update
  only its own fragments.
- **Multiple scenes per app**: combine overview dashboards with producer-owned detail scenes.
- **Interactive desktop rendering**: the Electron renderer supports responsive cards,
  navigation, links, tables, metrics, themes, and unseen-update indicators.
- **Native visual summaries**: combine KPI summaries, metric groups, Markdown, temporal line
  charts, and tables with expandable row-owned chart and text details.
- **MCP integration**: automations can publish through `mrp_upsert_scene_fragment` as an
  additive output without changing their primary result or source-call budget.
- **Reusable consumer profiles**: create and launch local apps with validated profile,
  relay, scene, window, and appearance settings.

## How it works

```text
Agent workflows ── MCP ─────────┐
                               ├── MRP relay ── Your app
Scripts / services ─ SDK/HTTP ──┘   retain + compose   render + personalize
```

Sources collect their own data and publish semantic UI fragments. The relay validates
ownership, retains the latest state, and streams composed scenes to the consumer.
The app renders those scenes; it does not become the source of truth for your domain data.

MRP is **experimental, pre-1.0, and local-first**. The implemented reference path is
MCP publication → relay → Electron. Standalone web consumers, React/Angular embedding,
and production-ready remote deployment remain planned—not current capabilities.
See the [road map](./docs/planning/2026-11-12-road-map.md).

## Quick Start

1. Install and configure MRP:

   ```bash
   npm install
   npm run setup
   ```

2. Restart Copilot and start the relay:

   ```bash
   npm start --workspace @mrp/relay
   ```

3. In another terminal, launch MRP Desktop with the app ID selected during setup:

   ```bash
   npm start --workspace @mrp/desktop-app -- --app-id <app-id>
   ```

4. In the authoring chat for an existing automation, ask:

   > Use the `connect-automation-to-mrp` skill to add this automation to my MRP app.
   > Add an overview KPI and a detail table using only data it already collects. Preserve
   > its original prompt, schedule, configuration, normal output, existing destinations,
   > and source-call budget. Ask before running the automation.

   After an approved run, confirm the normal report succeeds, publication reports
   `MRP: delivered`, and the fragments appear in the app.

See the [complete quick start](./docs/setup/2026-11-12-quick-start.md) for detailed setup and
verification.

## Documentation

### Workspace Components

Each package/app has its own purpose, high-level design, boundaries, and development notes:

| Workspace                                                                          | Purpose                                                                      |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [`@mrp/core`](./packages/mrp-core/README.md)                                       | Shared protocol contracts, validation, scene state, and transport utilities. |
| [`@mrp/producer-sdk`](./packages/mrp-producer-sdk/README.md)                       | Typed fragment publication to the relay with bounded retries.                |
| [`@mrp/mcp-service`](./packages/mrp-mcp-service/README.md)                         | Publication-only MCP adapter for automation hosts.                           |
| [`@mrp/relay`](./packages/mrp-relay/README.md)                                     | App-scoped scene composition, durable retention, and WebSocket delivery.     |
| [`@mrp/app-manager`](./packages/mrp-app-manager/README.md)                         | Local consumer profile validation and persistence.                           |
| [`@mrp/app-manager-mcp-service`](./packages/mrp-app-manager-mcp-service/README.md) | Local stdio MCP tools for profile authoring.                                 |
| [`@mrp/electron-sdk`](./packages/renderer-sdks/electron/README.md)                 | Reusable Electron lifecycle and semantic dashboard rendering.                |
| [`@mrp/desktop-app`](./apps/desktop/README.md)                                     | Generic first-party Desktop launcher with profile-isolated state.            |

### Project Documentation

- [Documentation index](./docs/README.md)
- [Protocol specification v0.2](./docs/architecture/2026-11-30-mrp-spec-v0.2.md)
- [MCP and MRP architecture](./docs/architecture/2026-11-12-mcp-and-mrp.md)
- [Automation integration guide](./docs/setup/2026-11-12-automation-integration-guide.md)
- [App examples and bootstrap prompt](./app-examples/)
- [Feature documentation](./docs/features/README.md)
- [Consumer app profiles](./docs/features/cross-component/2026-11-12-consumer-app-profiles/)
- [Road map](./docs/planning/2026-11-12-road-map.md)
- [Contributing](./CONTRIBUTING.md)
- [Security policy](./SECURITY.md)
- [Apache License 2.0](./LICENSE)
