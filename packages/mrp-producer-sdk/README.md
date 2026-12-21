---
title: "@mrp/producer-sdk"
description: "Typed, validated HTTP publication of producer-owned MRP fragments."
---

# @mrp/producer-sdk

## Purpose

Lets an automation or application publish data it already collected without implementing
relay HTTP details itself. `MrpProducerClient` validates a fragment, sends it to the relay,
and returns a delivery receipt; it does not collect source data or render UI
([src/client.ts:121](./src/client.ts#L121)).

## High-Level Design

```mermaid
flowchart LR
  caller["Application or MCP service"] --> sdk["MrpProducerClient"]
  core["Core schema"] --> sdk
  sdk --> relay["Relay HTTP ingress"]
  relay --> consumer["Connected consumers"]
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

| Surface               | Responsibility                                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `MrpProducerClient`   | HTTP(S) relay URL, optional bearer credential, timeout, bounded retries, and injectable `fetch` ([src/client.ts:28](./src/client.ts#L28)).             |
| `upsertSceneFragment` | Validates before network I/O; publishes to `PUT /v1/apps/<appId>/scenes/<sceneId>/fragments/<fragmentId>` ([src/client.ts:143](./src/client.ts#L143)). |
| `MrpProducerError`    | Sanitized message, classified code, retryability, and optional HTTP status ([src/client.ts:17](./src/client.ts#L17)).                                  |
| Public exports        | Client plus selected schemas and types re-exported from core ([src/index.ts:1](./src/index.ts#L1)).                                                    |

The schema requires both app and scene identity and supports data updates or fragment status
([../mrp-core/src/types/scene-fragment-types.ts](../mrp-core/src/types/scene-fragment-types.ts)).

## Publication Flow

```mermaid
flowchart LR
  input["Validate input"] --> request["Timed HTTP PUT"]
  request --> receipt["Parse delivery receipt"]
  request --> failure["Classify failure"]
  failure --> retry["Retry transient failures within budget"]
  retry --> request
  failure --> error["Throw when terminal or exhausted"]
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

Defaults are a 10-second per-attempt timeout, three attempts, and a 250-ms initial retry
delay that doubles between retries. Authentication/authorization and ordinary client errors
are not retried; timeouts, rate limits, and server failures are classified as retryable.
Relay-rejected invalid requests include a bounded, control-character-normalized,
credential-redacted relay detail so scene-shell and schema mismatches are actionable without
exposing raw diagnostics.
Successful responses must contain a receipt, directly or in the legacy `result` envelope.
([src/client.ts:49](./src/client.ts#L49), [src/client.ts:130](./src/client.ts#L130))

## Usage and Configuration

Supply options from host configuration, not from domain report content:

```ts
import { MrpProducerClient } from "@mrp/producer-sdk";

const client = new MrpProducerClient({
  relayUrl: "http://127.0.0.1:47821",
  ...(process.env.MRP_API_KEY ? { apiKey: process.env.MRP_API_KEY } : {}),
});

// input is a validated-contract UpsertSceneFragmentInput built from existing data.
const receipt = await client.upsertSceneFragment(input);
```

The SDK has no environment loader or background process; its caller owns configuration and
decides how publication failure affects the automation. An additive integration must keep
the automation's normal outcome independent of MRP delivery
([integration guide](../../docs/setup/2026-11-12-automation-integration-guide.md)).

## Development and Scope

After building core, run from the repository root:

```bash
npm run build --workspace @mrp/producer-sdk
npm run test --workspace @mrp/producer-sdk
npm run typecheck --workspace @mrp/producer-sdk
```

See [package.json:18](./package.json#L18). Existing tests verify authenticated publication,
transient retry, and non-retried sanitized authentication failure
([tests/client.test.ts:28](./tests/client.test.ts#L28)).
Consumer transport, profile storage, durable relay persistence, and producer interaction
routing are outside this client implementation.

## Related Documentation

- [MCP publication adapter](../mrp-mcp-service/README.md)
- [Relay](../mrp-relay/README.md)
- [Local automation flow](../../docs/features/cross-component/2026-11-12-local-automation-mcp-flow/)
