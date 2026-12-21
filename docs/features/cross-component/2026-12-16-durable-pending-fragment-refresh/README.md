# Durable Pending Fragment Refresh

**Status:** Implemented for local MCP publication and Electron consumers.

## Purpose and Ownership

MRP must preserve the latest already-collected fragment result when its relay cannot be
reached and recover that result when the relay starts. A fragment-scoped retry endpoint
remains available for exceptional recovery without starting the source automation; normal
widgets do not expose a manual Refresh button.

| Component                                 | Responsibility                                                                                     |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [`mrp-mcp-service`](./mrp-mcp-service/)   | Enables durable outbox storage for MCP fragment publications.                                      |
| [`mrp-producer-sdk`](./mrp-producer-sdk/) | Validates, atomically retains, delivers, and exactly removes pending publications.                 |
| [`mrp-relay`](./mrp-relay/)               | Drains pending files at startup and implements fragment-scoped refresh through normal composition. |
| [`electron-sdk`](./electron-sdk/)         | Receives retained scenes automatically and retains a programmatic retry bridge, without widget buttons. |

## User and Protocol Behavior

Each validated `UpsertSceneFragmentInput` is retained under the publication-outbox namespace
before network delivery. Only the latest pending payload for an app, scene, and fragment is
kept. Successful delivery removes that exact publication; a newer replacement survives an
older in-flight completion, and failed delivery remains pending.

Relay startup discovers pending publications and sends them through the existing validated
fragment handler. That path preserves fragment ownership, serialized composition, durable
relay snapshot commit, and WebSocket broadcast. Canonical relay state is committed even when
no Electron consumer is connected.

The refresh endpoint is:

```text
POST /v1/apps/{appId}/scenes/{sceneId}/fragments/{fragmentId}/refresh
```

It processes only that fragment's current pending payload. No pending payload returns HTTP
404 with `{ "error": "pending_publication_not_found" }`. The programmatic Electron helper
classifies only that result as an expected no-op; other failures have explicit error details.
An unsupported route is reported separately from absent pending data.

Closing Desktop does not keep a successful publication pending: the relay commits its
snapshot and acknowledges independently of connected consumers. Desktop receives the latest
retained scene on connection/reconnection. Startup recovery and this automatic catch-up make
per-widget Refresh buttons unnecessary; no renderer filesystem checks or pending-availability
polling are introduced.

## Architecture and Safety

- Pending files live below `$MRP_HOME/publication-outbox`, never in relay `snapshot.json`.
- Same-directory temporary-file rename makes replacement atomic.
- A fragment-local cross-process lock serializes replacement and exact deletion.
- Publication identifiers prevent completion of an older delivery from deleting newer data.
- Files contain only the validated publication envelope and payload. Credentials, automation
  prompts, transcripts, and delivery history are excluded.
- Refresh republishes previously collected data; it does not execute or schedule automation.
- Existing WebSocket keyframe and reconnect behavior is unchanged.

## Implemented and Deferred Scope

Implemented scope includes latest-pending storage, exact successful deletion, retained failed
delivery, relay startup drain, fragment refresh HTTP handling, and automatic consumer catch-up.

Explicitly deferred scope includes starting or running automations, interaction-event delivery,
publication history, remote outbox replication, and a separate reload action.

## Configuration and Operations

`MRP_HOME` selects the shared local data root and defaults to `~/.mrp`. The MCP service and
relay must use the same value to share pending publications. Broad relay API-key rules apply
to the refresh endpoint. The Electron consumer uses its existing relay API key.
Deploying this endpoint requires restarting the updated relay; reloading Desktop alone does
not replace an already-running relay process.

## Validation

Focused automated tests cover atomic latest replacement, exact deletion during an older/newer
race, retained retryable failure, startup drain, refresh authentication and success, the exact
expected 404, non-404 renderer-facing errors, and rendered button labeling. Affected workspace
builds, typechecks, and tests validate the integrated contracts.

## Follow-up

- [Local automation MCP flow](../2026-11-12-local-automation-mcp-flow/)
- [Durable relay storage](../../components/mrp-relay/2026-11-12-durable-relay-storage.md)
- [Scoped producer credentials](../../components/mrp-relay/2026-12-09-scoped-producer-credentials.md)
- [MCP and MRP boundary](../../../architecture/2026-11-12-mcp-and-mrp.md)
- [Producer-authoritative interactions](../2026-11-12-producer-authoritative-interactions/)
