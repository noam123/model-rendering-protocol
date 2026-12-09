---
title: "@mrp/app-manager"
description: "Local consumer app-profile contracts and filesystem persistence."
---

# @mrp/app-manager

## Purpose

Allows multiple named MRP consumer experiences without creating a product repository for
each one. `AppProfileManager` owns local profile validation, listing, creation, updates, and
resolved paths; it is a library, not a relay or standalone app
([src/app-profile-manager.ts:65](./src/app-profile-manager.ts#L65)).

## High-Level Design

```mermaid
flowchart LR
  author["Local profile MCP service"] --> manager["AppProfileManager"]
  desktop["Desktop launcher"] --> manager
  schema["Versioned profile schema"] --> manager
  manager --> disk["Local profile directories"]
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

| Surface                                 | Responsibility                                                                                                                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppProfileSchema`                      | Version 1 manifest: stable ID, display name, relay, scene subscriptions, window size, and optional theme/credential reference ([src/types/profile-types.ts](./src/types/profile-types.ts)). |
| `listAppProfiles` / `getAppProfile`     | Return valid profiles or explicit invalid-list entries; malformed profiles do not hide valid neighbors ([src/app-profile-manager.ts:82](./src/app-profile-manager.ts#L82)).                 |
| `createAppProfile` / `updateAppProfile` | Derive or validate IDs, validate changes, and persist the manifest ([src/app-profile-manager.ts:170](./src/app-profile-manager.ts#L170)).                                                   |
| `resolveAppProfile`                     | Return the validated profile and managed manifest, appearance, and state paths ([src/app-profile-manager.ts:150](./src/app-profile-manager.ts#L150)).                                       |

Exports are collected in [src/index.ts:1](./src/index.ts#L1).
The currently accepted consumer target is `mrp-desktop`; the primary scene must belong to the
unique subscription list ([src/types/profile-types.ts](./src/types/profile-types.ts)).

## Persistence Flow

```mermaid
flowchart LR
  update["Validate update"] --> lock["Acquire per-profile lock"]
  lock --> read["Read and validate current profile"]
  read --> merge["Merge allowed settings"]
  merge --> write["Write and sync temporary manifest"]
  write --> replace["Rename to app.json and release lock"]
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3;
  linkStyle default stroke:#8b949e;
```

Updates use an exclusive lock with bounded retries, then atomic manifest replacement.
Profile/manifest and managed state/appearance paths are checked against symlinks. Credential
references must be URI-shaped; credential resolution is not implemented here
([src/app-profile-manager.ts:306](./src/app-profile-manager.ts#L306),
[src/app-profile-manager.ts:353](./src/app-profile-manager.ts#L353),
[src/types/profile-types.ts](./src/types/profile-types.ts)).

## Configuration and Storage

```text
~/.mrp/apps/<app-id>/
  app.json
  appearance/
  state/
```

`new AppProfileManager({ mrpHome })` overrides the default `~/.mrp` root. The library does
not read `MRP_HOME` directly; CLI/host adapters pass it. Default relay URL is
`http://127.0.0.1:47821`; default scene ID is `scene.<app-id>`
([src/app-profile-manager.ts:73](./src/app-profile-manager.ts#L73),
[src/app-profile-manager.ts:170](./src/app-profile-manager.ts#L170)).

## Development and Current Scope

From the repository root:

```bash
npm run build --workspace @mrp/app-manager
npm run test --workspace @mrp/app-manager
npm run typecheck --workspace @mrp/app-manager
```

Scripts are in [package.json:18](./package.json#L18). Existing tests cover profile round
trips, invalid IDs, malformed manifests, concurrent updates, subscription invariants, and
managed-directory symlink rejection
([src/app-profile-manager.test.ts:31](./src/app-profile-manager.test.ts#L31)).

Profile removal, migrations beyond version 1, synchronization, credential-store resolution,
and general automation artifact management are not available profile operations.
The [personal task storage design](../../docs/architecture/2026-11-12-automation-artifacts-and-personal-task-state.md)
is a historical overlay-only baseline, not implemented by this manager.
[Attention Scheduler](../../docs/architecture/2026-11-23-attention-context-scheduler.md)
owns its proposed operational task store separately; SQLite is a scheduler-only candidate,
not a replacement for app/profile/configuration JSON.

## Related Documentation

- [Consumer app profiles](../../docs/features/cross-component/2026-11-12-consumer-app-profiles/)
- [Local profile MCP service](../mrp-app-manager-mcp-service/README.md)
- [Desktop app](../../apps/desktop/README.md)
