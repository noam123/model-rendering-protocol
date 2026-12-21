---
title: "@mrp/app-manager-mcp-service"
description: "Local stdio MCP access to managed MRP consumer app profiles."
---

# @mrp/app-manager-mcp-service

## Purpose

Lets an authoring agent select or configure local MRP apps without manipulating profile
files itself. It exposes only managed profile operations through MCP and delegates storage
to `AppProfileManager` ([src/server.ts:17](./src/server.ts#L17)).

## High-Level Design

```mermaid
flowchart LR
  agent["Local authoring MCP client"] --> service["App-manager MCP service"]
  service --> manager["AppProfileManager"]
  manager --> profiles["MRP home / apps"]
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

| Tool                            | Public behavior                                                              |
| ------------------------------- | ---------------------------------------------------------------------------- |
| `mrp_list_apps`                 | List ready summaries and invalid-profile entries.                            |
| `mrp_get_app`                   | Read a profile using a validated app ID.                                     |
| `mrp_create_app`                | Create a profile using the manager's input schema.                           |
| `mrp_update_app`                | Update mutable profile settings without changing its ID.                     |
| `mrp_upsert_automation_host`    | Create or replace one validated host connection while preserving bindings.   |
| `mrp_upsert_automation_binding` | Create or replace one producer binding whose `hostId` is already configured. |

All six tools are registered in `registerAppManagerTools`
([src/server.ts:36](./src/server.ts#L36)). Success includes text and structured content;
failures return `isError` with a manager error code and message
([src/server.ts:119](./src/server.ts#L119)).

## Request Flow

```mermaid
flowchart LR
  request["MCP profile call"] --> validate["Validate managed arguments"]
  validate --> manager["Read or update through manager"]
  manager --> result["Return profile or list"]
  manager --> error["Return explicit tool error"]
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

`startMrpAppManagerMcpService` connects a `StdioServerTransport`; there is no HTTP mode.
It must run on the machine whose profiles are being configured, not on a remote publication
server ([src/server.ts:29](./src/server.ts#L29)).
Filesystem validation, locking, and atomic replacement belong to the manager, not duplicated
tool handlers
([../mrp-app-manager/src/app-profile-manager.ts:240](../mrp-app-manager/src/app-profile-manager.ts#L240)).

## Configuration and Running

The CLI passes optional `MRP_HOME` to `AppProfileManager`; otherwise its store is `~/.mrp`.
No relay URL or publication credential is required by this service
([src/cli.ts:6](./src/cli.ts#L6)).

After building the manager and this workspace, an MCP host can launch
`mrp-app-manager-mcp-service`. The executable wrapper imports the built CLI
([bin/mrp-app-manager-mcp-service.js:1](./bin/mrp-app-manager-mcp-service.js#L1)).
For the normal local Copilot flow, register the service and install the authoring skill with:

```bash
npm run setup:copilot
```

Copilot spawns the configured executable as a stdio child and owns its stdin/stdout connection
and lifecycle. The setup registration uses the active Node executable with `dist/cli.js` as an
argument, so generated-file execute permissions are irrelevant. It is not a separately started
profile daemon.

For development or transport debugging, direct stdio execution from the repository root is:

```bash
node packages/mrp-app-manager-mcp-service/dist/cli.js
```

The tools accept app IDs and typed settings, not arbitrary filesystem paths. Supply
credential references rather than plaintext secrets; this service does not resolve them
([src/server.ts:55](./src/server.ts#L55),
[../mrp-app-manager/src/types/profile-types.ts](../mrp-app-manager/src/types/profile-types.ts)).

## Development and Boundaries

```bash
npm run build --workspace @mrp/app-manager-mcp-service
npm run test --workspace @mrp/app-manager-mcp-service
npm run typecheck --workspace @mrp/app-manager-mcp-service
```

Run from the root after building `@mrp/app-manager`; see [package.json:22](./package.json#L22).
The native MCP test verifies the exact six-tool catalog, profile operations, host and binding
upserts, and deterministic missing-host failure
([tests/server.test.ts:11](./tests/server.test.ts#L11)).

This service neither publishes fragments nor launches apps, queries domain data, or implements
the planned automation output store. Register the separate
[publication MCP service](../mrp-mcp-service/README.md) for runtime automation delivery.

App-profile version 2 host and producer-binding upserts are implemented through this
local-only service. They persist trusted configuration only; they do not provision or repair
a host, connect an extension, launch an automation, accept raw filesystem paths or arbitrary
controller prompts, or resolve plaintext credentials.

## Related Documentation

- [App-manager library](../mrp-app-manager/README.md)
- [Profile feature and ownership](../../docs/features/cross-component/2026-11-12-consumer-app-profiles/)
- [Integration and MCP registration](../../docs/setup/2026-11-12-automation-integration-guide.md)
