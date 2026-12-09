# mrp-core Ownership

**Status:** Implemented.

`@mrp/core` owns protocol version `0.2`, labeled scene and style types, simplified layout,
fragment schemas, KPI child slots, scene snapshots, and scene-local WebSocket sequence tracking.

Public inputs are frames, capabilities, interactions, and fragment publication payloads.
Outputs are validated types, Zod schemas, immutable scene snapshots, and keyframe requests.

Invariants:

- scenes require `label`, `updatedAt`, layout, and elements;
- KPI Summary requires one primary metric and at most one text child per optional slot;
- leaf elements do not accept children;
- a `SceneState` never switches app or scene identity;
- transport gaps are tracked independently by `sceneId`.

Validation covers valid v0.2 payloads, rejected flat KPI payloads, identity mismatches,
fragment descriptor retention, and interleaved scene sequences.

Durable serialization and unrestricted recursive composites remain deferred. See the
[global record](../) and [v0.2 specification](../../../../architecture/2026-11-30-mrp-spec-v0.2.md).
