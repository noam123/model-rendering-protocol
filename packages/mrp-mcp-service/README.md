---
title: "@mrp/mcp-service"
description: "Publication-only MCP adapter between automations and the MRP producer SDK."
---

# @mrp/mcp-service

## Purpose

Makes MRP publication discoverable to MCP-capable automation hosts. It exposes
`mrp_upsert_scene_fragment` and delegates delivery to `MrpProducerClient`; it neither queries
domain sources nor manages app profiles
([src/server.ts:33](./src/server.ts#L33), [src/server.ts:123](./src/server.ts#L123)).

## High-Level Design

```mermaid
flowchart LR
  host["Automation MCP client"] --> service["Publication MCP service"]
  service --> sdk["Producer SDK"]
  sdk --> relay["Relay HTTP ingress"]
  relay --> consumer["MRP consumer"]
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

| Component             | Role                                                                                                                                         |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `cli.ts`              | Loads environment settings, creates the producer client, starts the service, and reports startup failures ([src/cli.ts:7](./src/cli.ts#L7)). |
| `config.ts`           | Separates outbound relay options from inbound MCP transport settings ([src/config.ts:34](./src/config.ts#L34)).                              |
| `createMrpMcpService` | Registers the single publication tool with the shared input schema ([src/server.ts:33](./src/server.ts#L33)).                                |
| `startMrpMcpService`  | Chooses stdio by default or Streamable HTTP when a port is configured ([src/server.ts:43](./src/server.ts#L43)).                             |

## Request Flow

```mermaid
flowchart LR
  call["MCP tool invocation"] --> schema["Validate publication arguments"]
  schema --> publish["SDK validates and publishes"]
  publish --> result["Structured receipt and text result"]
  publish --> error["Sanitized MCP error result"]
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

Publication errors return `isError` with code, message, and retryability instead of raw
provider details. HTTP mode handles each `POST /mcp` using a fresh MCP server/transport and
also serves `GET /health`; it is not the relay's consumer WebSocket endpoint
([src/server.ts:73](./src/server.ts#L73), [src/server.ts:123](./src/server.ts#L123)).

## Configuration and Running

| Environment                  | Meaning                                         |
| ---------------------------- | ----------------------------------------------- |
| `MRP_RELAY_URL`              | Required HTTP(S) relay destination.             |
| `MRP_API_KEY`                | Optional outbound relay bearer credential.      |
| `MRP_CONNECTOR_TIMEOUT_MS`   | Per-attempt timeout; SDK default is 10,000 ms.  |
| `MRP_CONNECTOR_MAX_ATTEMPTS` | Attempt budget; SDK default is three.           |
| `MRP_MCP_PORT`               | Enables Streamable HTTP; absent means stdio.    |
| `MRP_MCP_HOST`               | HTTP listen host, default `127.0.0.1`.          |
| `MRP_MCP_API_KEYS`           | Comma-separated inbound MCP bearer credentials. |

Settings are resolved in [src/config.ts:34](./src/config.ts#L34); retry defaults are in
[../mrp-producer-sdk/src/client.ts:130](../mrp-producer-sdk/src/client.ts#L130).
Non-loopback HTTP binding requires inbound keys. Those keys are distinct from the outbound
relay key; HTTP mode does not terminate TLS
([src/server.ts:62](./src/server.ts#L62)).

After building dependencies and this workspace, an MCP host can launch the registered
`mrp-mcp-service` executable. For the normal local Copilot flow, configure both MCP services
with:

```bash
npm run setup:copilot
```

Copilot then spawns this service as a stdio child and owns its stdin/stdout connection and
lifecycle. The generated registration uses the active Node executable with `dist/cli.js` as
an argument, avoiding reliance on generated-file execute permissions. Do not start another
stdio instance as a long-running workspace process.

For development or transport debugging, a direct stdio launch from the repository root is:

```bash
MRP_RELAY_URL=http://127.0.0.1:47821 node packages/mrp-mcp-service/dist/cli.js
```

The npm executable uses an executable wrapper under `bin/`; executable and build/test scripts
are defined in [package.json:9](./package.json#L9).
Use the [integration guide](../../docs/setup/2026-11-12-automation-integration-guide.md) for host
registration. A local relay is reachable only from a runtime with access to that host.

## Development and Limitations

```bash
npm run build --workspace @mrp/mcp-service
npm run test --workspace @mrp/mcp-service
npm run typecheck --workspace @mrp/mcp-service
```

Run from the root after building core and the producer SDK. Tests cover native tool
discovery/publication, concurrent stateless HTTP clients, and refusal of unsecured
non-loopback binding ([tests/server.test.ts:32](./tests/server.test.ts#L32)).

This package does not retain scenes, expose local app tools, or implement task artifact
storage. Register the separate [app-manager MCP service](../mrp-app-manager-mcp-service/README.md)
locally for profile authoring; see the [architecture boundary](../../docs/architecture/2026-11-12-mcp-and-mrp.md).
