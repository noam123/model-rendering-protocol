# Electron SDK Responsibility

**Status:** Implemented.
**Global feature:** [Durable Pending Fragment Refresh](../README.md).

The Electron main process sends fragment refresh requests through
[`fragment-refresh-utils.ts`](../../../../../packages/renderer-sdks/electron/src/main/fragment-refresh-utils.ts),
using the configured relay URL and existing relay API key. IPC and preload contracts in
`shared/channels.ts`, `preload/index.ts`, and `types/mrp-consumer-types.ts` keep relay access
outside renderer JavaScript.

[`mrp-renderer.tsx`](../../../../../packages/renderer-sdks/electron/src/renderer/mrp-renderer.tsx)
does not render per-widget Refresh controls or refresh-specific error banners. Normal
freshness comes from relay startup recovery and retained keyframes on connection/reconnection.
Management controls, unseen-update indicators, and producer operational status are unchanged.

The internal bridge remains available for exceptional recovery. Only
`pending_publication_not_found` is an expected no-op. Other failures return explicit details
and log HTTP status without raw relay diagnostics. Unsupported routes and authentication
failures are distinguished from absent pending data.

Focused main-process tests cover success, the exact expected 404 versus an unsupported
endpoint, rejected credentials, non-404 failures, and non-JSON error responses.
Renderer tests and browser checks verify the absence of widget Refresh controls while
retaining management actions. The SDK does not start automations, inspect producer files,
poll for pending availability, or change WebSocket/keyframe behavior. File existence is not
a consumer contract.

Deployment requires restarting the updated relay as well as reloading the rebuilt Desktop
renderer. Reloading Desktop alone cannot add the refresh route to an already-running relay.
