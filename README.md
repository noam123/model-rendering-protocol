# Model Rendering Protocol

MRP is a local-first protocol and runtime for composing UI fragments from independent
automations into shared applications. Automations keep their existing behavior while MRP
provides an additional path for validated, retained, and interactive visual output.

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
- **MCP integration**: automations can publish through `mrp_upsert_scene_fragment` as an
  additive output without changing their primary result or source-call budget.
- **Reusable consumer profiles**: create and launch local apps with validated profile,
  relay, scene, window, and appearance settings.

## Demo

[![Copilot publishes a synthetic automation fragment through the MRP relay and the Desktop dashboard updates](./docs/assets/mrp-copilot-dashboard-demo.gif)](./docs/assets/mrp-copilot-dashboard-demo.mp4)

The replay shows Copilot publishing an automation fragment through MRP and the Desktop
dashboard updating. [Watch the higher-quality MP4](./docs/assets/mrp-copilot-dashboard-demo.mp4).

```text
automation -> MRP MCP service -> relay -> client SDK
```

MRP is model-, agent-, application-, and data-source-agnostic. The reference implementation
uses an MCP-capable automation host, GitHub Copilot for authoring, and an Electron consumer.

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

4. Ask Copilot to use `connect-automation-to-mrp` to add an existing automation, then run it
   and confirm the fragment appears in MRP Desktop.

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
