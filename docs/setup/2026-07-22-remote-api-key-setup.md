# Remote MRP Relay with API Keys

> **Current status:** remote deployment is deferred until the local MVP behavior is
> accepted. This guide is retained as future setup reference.

This setup keeps MRP generic while enabling secure remote producers and consumers.

## Compatibility and breaking-change note

- **Default local behavior is unchanged** when `MRP_API_KEYS` is not set.
- When `MRP_API_KEYS` is set, all state-bearing endpoints require authentication:
  - `PUT /v1/apps/{appId}/scenes/{sceneId}/fragments/{fragmentId}`
  - legacy `POST /tools/*` compatibility routes
  - `WS /v1/apps/{appId}/scenes/{sceneId}`
- Producers and consumers that previously connected without a key must be updated to send one.

## Runtime environment

For local execution, copy `packages/mrp-relay/.env.example` to
`packages/mrp-relay/.env` and set:

```bash
MRP_RELAY_HOST=0.0.0.0
MRP_RELAY_PORT=8080
MRP_API_KEYS=<comma-separated-keys>
MRP_ADMIN_API_KEYS=<comma-separated-admin-keys>
```

The relay start script loads that file with Node's `--env-file` option. Keep `.env` local and
never commit credentials. For hosted deployments such as Azure Container Apps, inject the same
variables through the platform environment instead of copying the file into the image.

## Producer authentication

Producers publish scene fragments through
`PUT /v1/apps/{appId}/scenes/{sceneId}/fragments/{fragmentId}` with:

- `Authorization: Bearer <api-key>` header, or
- `?apiKey=<api-key>` query parameter.

Header-based auth is preferred for producer calls.

Administrator inventory and deletion use a separate bearer credential from
`MRP_ADMIN_API_KEYS`. The Electron main process reads one such credential from
`MRP_ADMIN_API_KEY`; it is never exposed to renderer JavaScript.

## Consumer authentication (WebSocket)

Consumers connect to:

```text
wss://<relay-host>/v1/apps/<appId>?sceneId=<sceneId>&consumerId=<id>&apiKey=<api-key>
```

Browser-based consumers typically use the `apiKey` query parameter because they cannot always set custom WebSocket headers in every environment.

## Deployment shape (clean separation)

1. Deploy `@mrp/relay` as the remote relay (Azure Container Apps).
2. Deploy web consumer separately (Azure Static Web Apps).
3. Keep relay protocol-generic: validation, composition, and fanout only.
4. Keep domain logic in producers and consumer presentation layers.

## Operational guidance for local and remote automations

- Local-only automations can continue to run without changes if `MRP_API_KEYS` is empty.
- If `MRP_API_KEYS` is enabled, every producer/consumer integration must pass a key.
- Recommended migration order:
  1. Add key support to all producers and consumers.
  2. Validate against local relay with `MRP_API_KEYS` enabled.
  3. Deploy remote relay and switch traffic.
