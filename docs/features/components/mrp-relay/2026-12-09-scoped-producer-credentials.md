# Scoped Producer Credentials

**Status:** Implemented for native fragment publication and the legacy
`mrp_upsert_scene_fragment` HTTP compatibility route.

**Owner boundary:** `@mrp/relay` parses producer credential configuration, authenticates the
claimed producer identity, and rejects mismatches before canonical state changes. Producers
only receive their own secret and continue sending an ordinary bearer token.

## Purpose and User-Visible Behavior

MRP's composition advantage depends on one automation being unable to replace another
automation's retained fragment. Fragment ownership checks already prevent a different
`producerId` from taking over an existing fragment, but a shared relay credential did not bind
the caller to the `producerId` in its payload.

When `MRP_PRODUCER_API_KEYS` is configured, each publication key is assigned to one exact
producer identity. Given a work-item producer key, when a request claims the pull-request
producer ID, the relay returns `401 unauthorized_producer`; no fragment, scene, snapshot, or
broadcast changes.

## Public Inputs and Outputs

The relay reads a JSON object from `MRP_PRODUCER_API_KEYS`:

```json
{
  "workflow.pull-requests": "pull-request-secret",
  "workflow.work-items": ["current-secret", "next-secret"]
}
```

String arrays support an explicit rotation window. Secrets are compared through the existing
constant-time hash comparison and are never logged. The setting protects:

- `PUT /v1/apps/{appId}/scenes/{sceneId}/fragments/{fragmentId}`; and
- `POST /tools/mrp_upsert_scene_fragment`.

When the setting is non-empty, broad `MRP_API_KEYS` credentials cannot publish fragments.
When it is empty, the previous local-development and shared-key behavior remains compatible.

## Implementation Design

- `parseProducerApiKeys` validates and normalizes environment configuration
  (`packages/mrp-relay/src/auth/auth-utils.ts`).
- `MrpRelayServerOptions.producerApiKeys` carries the identity-to-key mapping
  (`packages/mrp-relay/src/types/server-types.ts`).
- `startMrpRelayServer` parses the publication payload, validates path/body identity, then
  authenticates the payload's `producerId` before invoking the composition handler
  (`packages/mrp-relay/src/server.ts`).
- The packaged CLI reports only configured key and producer counts, never secret values
  (`packages/mrp-relay/src/main.ts`).

## Invariants and Failure Behavior

- Authentication occurs before `CompositeSceneManager` receives the publication.
- A key assigned to one producer is invalid for every other producer.
- A broad consumer/compatibility key cannot bypass scoped publication authentication.
- Missing producer configuration, missing credentials, and mismatched credentials all fail
  without revealing configured secret values.
- Existing fragment ownership, scene-shell, element-ID, and durable commit checks still run
  after authentication.
- Administrator credentials remain separate and cannot publish through this route.

## Configuration and Operations

Use unique random secrets, inject them through the runtime environment, and give each
automation only its assigned value. During rotation, configure both current and next values,
update the producer, verify publication, then remove the old value.

This static mapping is suitable for the local MVP and controlled self-hosting. It is not a
tenant identity system.

## Validation Coverage

Automated relay tests verify:

- parsing one and multiple credentials per producer;
- malformed configuration rejection;
- matching producer publication succeeds;
- another producer's valid key is rejected;
- a broad relay key cannot bypass scoped authentication;
- rejected publication does not create live state; and
- native and compatibility publication routes enforce the same identity binding.

## Deferred Scope

- app-, scene-, and fragment-level credential scopes;
- short-lived tokens and automatic rotation;
- revocation APIs and audit logs;
- scoped consumer credentials;
- tenant identity and hosted-service authorization; and
- asymmetric producer identity.

## Related Records

- [Boardstate and A2UI gap map](../../../architecture/2026-12-09-boardstate-a2ui-gap-map.md)
- [Local automation MCP flow](../../cross-component/2026-11-12-local-automation-mcp-flow/)
- [Producer-authoritative interactions](../../cross-component/2026-11-12-producer-authoritative-interactions/)
- [Remote API-key setup](../../../setup/2026-07-22-remote-api-key-setup.md)
