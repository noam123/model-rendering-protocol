# Durable Relay Storage

**Status:** Local snapshot persistence implemented. Hosted database adapters, retention,
backup automation, and schema migrations beyond version 1 remain deferred.

**Owner boundary:** `@mrp/relay` owns persistence, recovery, schema validation, corruption
handling, and the durability boundary. `@mrp/core` remains storage-agnostic.

## Purpose

Preserve the latest canonical app, scene, and fragment state across relay restarts without
turning producers or rendering consumers into recovery stores. The relay persists latest state,
not publication history, derived frames, or an event log.

## Persisted Contract

Each app has one versioned snapshot:

```text
$MRP_HOME/relay/apps/<app-id>/snapshot.json
```

The snapshot contains:

- schema version and readable `appId`;
- independent scenes with ID, label, `updatedAt`, layout, and optional style;
- producer-owned fragments, elements, ownership, version, freshness timestamps, and status;
- last successfully published elements when the newest publication is status-only.

It does not contain WebSocket connections, delivery counts, frame sequence numbers, frame
history, credentials, app-profile configuration, or Desktop-local hide and layout preferences.

## Storage Abstraction

`RelayStateStore` is the relay-owned data-access boundary:

```ts
interface RelayStateStore {
  loadApps(): Promise<StoredRelayApp[]>;
  commitApp(app: StoredRelayApp): Promise<void>;
  close?(): Promise<void>;
}
```

Implemented adapters:

- `InMemoryRelayStateStore` for explicit ephemeral runs and isolated tests;
- `JsonSnapshotRelayStateStore` for the durable local CLI.

The composite manager depends only on this interface. A future SQLite or hosted database
adapter can replace JSON without changing producer, consumer, HTTP, WebSocket, or composition
contracts.

## Atomic Mutation Boundary

For each fragment upsert or deletion, the relay:

1. validates ownership, version, scene configuration, and element uniqueness;
2. builds the complete candidate app snapshot without mutating live state;
3. writes a same-directory temporary file with private permissions;
4. flushes the temporary file with `fsync`;
5. atomically renames it to `snapshot.json`;
6. flushes the app and apps directories;
7. installs the candidate as live state;
8. broadcasts the resulting frame and returns success.

On Windows, Node directory `fsync` fails with `EPERM`, even after the snapshot was
renamed. The adapter instead flushes the temporary file and performs a same-directory
`MoveFileExW` replacement with `MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH`.
It invokes the Windows system PowerShell executable without a profile, using a fixed
encoded script and environment-carried paths rather than interpolated commands.
Native failures remain explicit storage errors; a missing temporary file after a failed
helper invocation is treated as an uncertain commit. POSIX directory flushing is unchanged.
The Windows durability boundary is the native write-through move, not POSIX directory
`fsync`; underlying filesystem and hardware flush guarantees still apply.

A commit failure before the atomic rename returns `storage_unavailable`; it does not mutate the
live scene or broadcast an uncommitted frame. A failure after rename has an uncertain
acknowledgement outcome: the relay retains the candidate as canonical live state because the
snapshot may already be durable, but it does not broadcast or return success. The producer
retries normally, producing another publication and fragment version. This is the same
committed-but-unacknowledged case as a process crash after rename and before the HTTP response;
idempotency keys remain deferred under YAGNI.

## Startup Recovery

Before listening for traffic, the relay:

1. opens the configured state store;
2. enumerates app snapshots;
3. validates schema version, paths, app identity, scenes, fragments, and elements;
4. reconstructs fragment ownership and canonical scenes;
5. generates fresh live keyframes and sequence numbers; and
6. only then accepts producer, administrator, and consumer connections.

Scene `updatedAt`, fragment versions, last-success timestamps, and current status survive the
restart. Frame sequence numbers restart because they are transport state, not canonical data.

Malformed JSON, unsupported schema data, path mismatches, symlinks, and invalid records fail
startup explicitly. The relay never silently falls back from durable to ephemeral mode.

## Configuration

The packaged relay CLI uses durable storage by default:

| Environment                        | Behavior                                    |
| ---------------------------------- | ------------------------------------------- |
| `MRP_HOME`                         | Application-data root; defaults to `~/.mrp` |
| `MRP_RELAY_STORAGE_MODE=durable`   | JSON snapshots; this is the default         |
| `MRP_RELAY_STORAGE_MODE=ephemeral` | Explicit in-memory operation                |

Programmatic runtimes require an explicitly injected store. Tests and disposable embedded
callers inject the in-memory adapter; production callers cannot accidentally inherit ephemeral
storage.

Only one relay process may write a given local storage root. Cross-process locking and shared
filesystem coordination remain deferred.

Windows durable operation requires system Windows PowerShell and permission to compile
the small `kernel32.dll` interop declaration with `Add-Type`. Restricted installations
fail publication explicitly rather than falling back to ephemeral storage or an unflushed
rename. The helper adds process-launch overhead to each snapshot commit.

## Validation Coverage

Automated tests cover:

- latest-state-only snapshots with no sequence or frame history;
- multiple independent scenes in one app snapshot;
- last-known elements plus current failure status;
- restart recovery and fresh keyframe reconstruction;
- ownership/version preservation and version-checked deletion after restart;
- atomic commit failure without live mutation or broadcast;
- committed-but-unacknowledged retry and recovery semantics;
- explicit HTTP storage errors;
- corrupt snapshot startup failure; and
- durable-default and explicit-ephemeral configuration.

The existing real-store restart/update/deletion test exercises Windows write-through
commits on Windows. A Windows-specific regression additionally verifies replacement,
literal quote-containing paths, and native failure without overwriting the last snapshot.

The full monorepo build, typecheck, and test suites cover the storage integration with the
existing producer, relay, and Electron contracts. A live packaged-relay acceptance verifies
multi-scene replay, last-known data plus current failure status, fresh transport sequences, and
version-checked deletion across process restarts.

## Deferred Scope

- migrations beyond schema version 1 and downgrade support;
- retention and compaction policies;
- automated backup, restore, and health tooling;
- durable lifecycle grace evidence beyond current fragment metadata;
- cross-process writers;
- SQLite or hosted database adapters; and
- remote encrypted backups and operational observability.

Replacing the Windows PowerShell bridge with a packaged native binding is follow-up
operational work; no generic plugin system or change to producer/MCP contracts is required.

## Related Records

- [Simplified scene and composite element model](../../../architecture/2026-11-30-simplified-scene-and-composite-element-model.md)
- [Fragment lifecycle and reconciliation](../../../architecture/2026-11-12-fragment-lifecycle-and-reconciliation.md)
- [MRP roadmap](../../../planning/2026-11-12-road-map.md)
