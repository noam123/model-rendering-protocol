# Model Rendering Protocol

MRP is an experimental, local-first runtime and protocol design for composing retained UI
fragments from independent automation producers. Each automation remains responsible for its
normal report, domain data, and side effects; MRP provides an additive output path that
validates, retains, composes, delivers, and renders generic UI primitives.

## Demo

[![Copilot publishes a synthetic automation fragment through the MRP relay and the Desktop dashboard updates](./docs/assets/mrp-copilot-dashboard-demo.gif)](./docs/assets/mrp-copilot-dashboard-demo.mp4)

The public-safe replay starts with a GitHub Copilot automation prompt and tool receipt, then
moves from a compact monitored KPI summary to a detailed trend and service-level table.
[Watch the higher-quality MP4](./docs/assets/mrp-copilot-dashboard-demo.mp4).

```text
automation -> MRP MCP service -> relay -> client SDK
```

The implemented local MVP supports app-scoped multi-scene composition, stable producer
fragment ownership, durable relay snapshots, profile-backed Electron consumption, and
additive MCP publication. Producer-authoritative interaction routing, additional renderers,
remote deployment, and standards-level interoperability remain planned.

MRP is designed to be model-, agent-, application-, and data-source-agnostic. The current
reference path uses an MCP-capable automation host, the GitHub Copilot App for authoring, and
the Electron client.

## Status and Positioning

MRP is pre-1.0 and should currently be evaluated as a durable multi-producer automation
dashboard and composition runtime, not as a universal rendering standard. Its current focus is
the combination of independent producer ownership, retained canonical composition, and
additive scheduled publication. Planned capabilities are identified explicitly rather than
presented as implemented behavior.

MRP does not replace generative-UI protocols such as
[A2UI](https://a2ui.org/specification/v1.0-a2ui/) or dashboard runtimes such as
[Boardstate](https://github.com/100yenadmin/boardstate). Its narrower boundary is that one
credentialed producer may replace only its own retained fragment without receiving authority
to rewrite the shared dashboard. See the
[Boardstate and A2UI gap map](./docs/architecture/2026-12-09-boardstate-a2ui-gap-map.md).

## Quick Start

1. Clone the repository, install dependencies, and run `npm run setup`. The guided command
   builds MRP, installs the `connect-automation-to-mrp` authoring skill, registers both local
   stdio MCP services, and lists existing app profiles before reusing one or creating one
   through the validated local app manager. Use `npm run setup:copilot` instead when only
   non-interactive Copilot/MCP registration is required.
2. Restart Copilot and verify a fresh authoring session discovers the local app tools while
   the automation runtime discovers `mrp_upsert_scene_fragment`. Copilot spawns and owns both
   stdio MCP child processes; do not start those workspaces separately.
3. Start the long-running local relay, then run the exact Desktop command printed by guided
   setup.
4. Create an automation that performs useful primary work, such as collecting and
   summarizing your active work items.
5. In the automation's authoring chat, ask:

   > Use the `connect-automation-to-mrp` skill to add this automation to MRP as an
   > additional output. Use only data it already collects. Show the items in a table
   > ordered by name in a Work Items scene, with a concise count in the Overview scene.
   > Preserve its prompt,
   > schedule, configuration, normal output, and source-call budget.

6. Launch the generic MRP Desktop app from the selected existing profile with
   `npm start --workspace @mrp/desktop-app -- --app-id <app-id>`. This command loads
   `~/.mrp/apps/<app-id>/app.json`; it does not create a profile. Alternatively, use a
   separate custom application repository that consumes the Electron renderer SDK.
7. For the first fragment in a scene, confirm the scene label, layout, and style choices
   the setup agent cannot infer. Approve a real automation run only after it reports that
   the prompt and configuration were preserved.
8. Confirm the normal automation result still succeeds, its output says `MRP: delivered`,
   and the fragment appears in the consumer.

See the [complete local quick start](./docs/setup/2026-11-12-quick-start.md) for commands, MCP
registration, the first-scene boundary, and current MVP limitations.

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
- [Boardstate and A2UI gap map](./docs/architecture/2026-12-09-boardstate-a2ui-gap-map.md)
- [Automation integration guide](./docs/setup/2026-11-12-automation-integration-guide.md)
- [Feature documentation](./docs/features/README.md)
- [Consumer app profiles](./docs/features/cross-component/2026-11-12-consumer-app-profiles/)
- [Road map](./docs/planning/2026-11-12-road-map.md)
- [Contributing](./CONTRIBUTING.md)
- [Security policy](./SECURITY.md)
- [Apache License 2.0](./LICENSE)
