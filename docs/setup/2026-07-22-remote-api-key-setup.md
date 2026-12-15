# Remote MRP Relay with API Keys

> **Current status:** remote deployment is deferred until the local MVP behavior is
> accepted. This guide is retained as future setup reference.

This setup keeps MRP generic while enabling secure remote producers and consumers.

## Compatibility and breaking-change note

- **Default local behavior is unchanged** when neither `MRP_API_KEYS` nor
  `MRP_PRODUCER_API_KEYS` is set.
- `MRP_API_KEYS` protects consumer WebSockets and unscoped legacy compatibility tools.
- `MRP_PRODUCER_API_KEYS` binds each publication credential to one exact `producerId`.
- When scoped producer keys are configured, `MRP_API_KEYS` cannot publish fragments.

## Runtime environment

For local execution, copy `packages/mrp-relay/.env.example` to
`packages/mrp-relay/.env` and set:

```bash
MRP_RELAY_HOST=0.0.0.0
MRP_RELAY_PORT=8080
MRP_API_KEYS=<comma-separated-consumer-and-compatibility-keys>
MRP_PRODUCER_API_KEYS='{"workflow.pull-requests":"secret-1","workflow.work-items":["secret-2","rotating-secret-2"]}'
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

For remotely reachable relays, use `MRP_PRODUCER_API_KEYS` instead of a shared publication
key. The environment value is a JSON object whose keys are exact producer IDs and whose
values are one secret or an array of secrets during rotation:

```json
{
  "workflow.pull-requests": "pull-request-secret",
  "workflow.work-items": ["current-work-item-secret", "next-work-item-secret"]
}
```

Given a payload claiming `producerId: "workflow.pull-requests"`, the relay accepts only a key
listed under that exact identity. A valid key assigned to another producer and any broad
`MRP_API_KEYS` credential are rejected before scene state changes.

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

- Local-only automations can continue to run without changes if both key settings are empty.
- Producers use their assigned `MRP_PRODUCER_API_KEYS` secret.
- Consumers and non-publication compatibility tools use `MRP_API_KEYS`.
- Recommended migration order:
  1. Assign stable producer IDs and one key per producer.
  2. Add scoped key support to every producer and consumer key support separately.
  3. Validate that one producer's key cannot publish as another producer.
  4. Deploy remote relay and switch traffic.
