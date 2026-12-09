# Minimal Fragment Lifecycle Slice

> Component records: [`mrp-core`](./mrp-core/), [`mrp-relay`](./mrp-relay/),
> [`electron-sdk`](./electron-sdk/), and [`desktop-app`](./desktop-app/).

**Status:** Implemented and accepted for the local MVP.

## Purpose

Remove obsolete retained widgets safely without waiting for the full automation
reconciliation system. Preserve a reversible local hide option for users who only want to
curate their own dashboard.

## Implemented Scope

- Canonical keyframes carry consumer-safe fragment descriptors: fragment and producer IDs,
  label, owned element IDs, version, and publication and freshness timestamps.
- `GET /v1/apps/{appId}/fragments?sceneId={sceneId}` returns metadata-only inventory.
- `DELETE /v1/apps/{appId}/scenes/{sceneId}/fragments/{fragmentId}` removes one fragment
  when `If-Match` agrees with its current version.
- Administrator routes use `MRP_ADMIN_API_KEYS`, separate from `MRP_API_KEYS`.
- Deletion atomically recomposes the scene, retains an empty scene shell when needed, and
  broadcasts a new keyframe.
- Electron stores hidden fragment IDs locally by app and scene, filters all elements owned by
  the fragment, and provides **Show again** without removing the configured scene tab.
- Electron offers **Hide for me** and confirmed **Remove from scene** actions.
- The Electron SDK accepts optional Dock and tray icon paths from the consuming application;
  it does not ship or assume product-specific branding.
- Generic MRP Desktop supplies neutral first-party resources, while tailor-made consumers
  own their icons and product identity in their own repositories.
- The administrator credential is supplied only to Electron main through SDK connection
  options; renderer code invokes a narrow IPC operation.

## Safety Decisions

- Producer silence never implies deletion.
- Inventory excludes element payloads.
- A version conflict rejects deletion instead of racing a new publication.
- A producer that is still active may recreate a deleted fragment on its next publication.
- Local hide never mutates canonical relay state.

## Deferred Scope

- `active`, `disabled`, and `orphaned` lifecycle state.
- Explicit automation-platform ownership metadata.
- Agency reconciliation and MCP administrative tools.
- [Grace policy](../2026-11-12-grace-policy/).
- [Durable relay storage](../../components/mrp-relay/2026-11-12-durable-relay-storage.md).

## Validation

- Core scene snapshots retain fragment descriptors.
- Composite-manager tests cover inventory, version conflict, deletion, and empty scenes.
- Relay tests cover separate administrator authorization, invalid/stale `If-Match`, and
  deletion keyframe broadcast.
- Electron tests cover hidden fragment element and detail-tab filtering.
- The SDK rejects empty app-supplied native images instead of silently setting invalid icons.
- MRP Desktop packages its neutral Dock and Retina tray resources independently of the SDK.
- Local runtime acceptance used two synthetic fragments through the normal relay path. The
  user hid and restored one fragment, then confirmed removal of the other. Relay inventory
  changed from both fragments to the retained fragment only, proving that local hide remained
  consumer-local while removal changed canonical scene state. No real automation or domain
  source ran during this acceptance.

## Related Design

- [Fragment lifecycle and reconciliation](../../../architecture/2026-11-12-fragment-lifecycle-and-reconciliation.md)
- [MCP and MRP boundary](../../../architecture/2026-11-12-mcp-and-mrp.md)
