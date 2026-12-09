# Simplified Multi-Scene Protocol

> Component records: [`mrp-core`](./mrp-core/), [`mrp-relay`](./mrp-relay/),
> [`mrp-producer-sdk`](./mrp-producer-sdk/), [`mrp-mcp-service`](./mrp-mcp-service/),
> [`electron-sdk`](./electron-sdk/), and [`desktop-app`](./desktop-app/).

**Status:** Implemented as the breaking MRP v0.2 local MVP contract.

**Owner boundary:** MRP owns scene and fragment schemas, app-scoped delivery, scene-local
ordering, and generic rendering. App profiles own configured scene membership, order, and
primary-scene selection. Producers own already-collected content. Consumers own local active
tab selection and responsive pixels.

## User-Visible and Protocol Behavior

One app can expose multiple independently updated screens. Desktop shows profile-ordered tabs
using canonical scene labels, starts on the profile's primary scene, and switches cached scenes
without reconnecting or asking the producer to approve navigation.

One app WebSocket carries all profile-configured scenes. Each scene retains its own sequence,
layout, style, fragments, lifecycle controls, and consumer-local customization state.

## Ownership

| Component                                 | Responsibility                                                              |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| [`mrp-core`](./mrp-core/)                 | v0.2 types, schemas, scene state, per-scene transport sequence tracking     |
| [`mrp-relay`](./mrp-relay/)               | direct fragment composition and app-scoped subscribed-scene fan-out         |
| [`mrp-producer-sdk`](./mrp-producer-sdk/) | validated v0.2 publication                                                  |
| [`mrp-mcp-service`](./mrp-mcp-service/)   | publication tool exposure using the v0.2 schema                             |
| [`electron-sdk`](./electron-sdk/)         | one app connection, scene cache, tabs, rendering, and scene-scoped controls |
| [`desktop-app`](./desktop-app/)           | profile scene order and primary scene passed into Electron                  |

## End-to-End Flow

```mermaid
flowchart LR
  profile["App profile\nprimarySceneId + sceneIds"] --> desktop["MRP Desktop"]
  producer["Producer fragment"] --> sdk["Producer SDK / MCP"]
  sdk --> relay["Relay scene compositor"]
  relay -->|"one app WebSocket\nframes retain sceneId"| desktop
  desktop --> cache["SceneState map"]
  cache --> tabs["Profile-ordered labeled tabs"]
```

## Implemented Scope

- Breaking protocol version `0.2`, without a dual-schema adapter.
- Required scene label and update timestamp.
- Minimal layout and appearance-only style.
- Independent overview and detail scenes.
- One app-scoped WebSocket with a validated scene subscription allowlist.
- Initial keyframe replay for all existing subscribed scenes.
- Independent sequence tracking and keyframe recovery per scene.
- Desktop scene cache and profile-ordered tabs.
- Scene-scoped hide, restore, grid customization, inventory, and fragment deletion.
- Slot-based KPI Summary validation and rendering.
- Producer SDK, MCP schema, descriptor, tests, and repository guidance migration.

## Safety and Failure Behavior

- App identity is validated on every scoped message.
- Consumer keyframe requests may address only subscribed scene IDs.
- Conflicting scene shells, producer takeover, duplicate elements, stale deletion versions, and
  invalid subscription lists are rejected.
- A gap in one scene does not invalidate another scene.
- Removing a fragment never removes an app-profile tab; an empty configured scene remains a
  valid screen.
- User-local settings remain keyed by app, scene, and fragment.

## Configuration and Operations

Profiles must include the primary scene in their unique ordered `sceneIds`. Desktop supplies
that list when opening `/v1/apps/<appId>`. Producers publish each fragment to exactly one
selected scene. Connecting one automation to another scene requires another explicit
publication target.

## Validation

Automated coverage verifies v0.2 schema rejection of v0.1 payloads, independent client
sequence tracking, direct scene composition, app isolation, one-socket multi-scene replay,
scene-specific keyframe recovery, profile option resolution, profile-ordered tab rendering,
KPI slots, and all affected workspace builds.

## Deferred Scope

- Durable snapshot I/O and process-crash semantics.
- Dynamic scene subscription changes after connection.
- Element-driven scene deep links and Back history.
- v0.1 compatibility adapters.
- Generic recursive composite schemas.
- Real automation prompt migration or execution without separate approval.

## Related Records

- [MRP v0.2 specification](../../../architecture/2026-11-30-mrp-spec-v0.2.md)
- [Simplified scene model](../../../architecture/2026-11-30-simplified-scene-and-composite-element-model.md)
- [Consumer app profiles](../2026-11-12-consumer-app-profiles/)
- [KPI Summary Widget](../2026-11-12-kpi-summary-widget/)
- [Durable Relay Storage](../../components/mrp-relay/2026-11-12-durable-relay-storage.md)
