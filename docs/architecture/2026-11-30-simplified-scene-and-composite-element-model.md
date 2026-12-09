---
title: "Simplified Scene and Composite Element Model"
description: "Accepted KISS/YAGNI direction for app-scoped scenes, layout and style, fragments, KPI composition, and durable snapshots."
---

# Simplified Scene and Composite Element Model

**Status:** Implemented protocol-first in MRP v0.2. Durable JSON snapshot I/O and
process-crash semantics remain deferred.

## Goal

Reduce the protocol and durable-storage model to properties with demonstrated current
behavior. Apply KISS and YAGNI:

- remove fields whose behavior can be derived or is not currently required;
- use one concept for one responsibility;
- keep producer data separate from consumer-local preferences;
- add extensibility only when a concrete use case requires it; and
- preserve explicit ownership and concurrency boundaries that already prevent data loss.

## Accepted Model

```text
App
├── Overview scene
│   ├── Flight summary fragment
│   ├── Work Items summary fragment
│   └── Pull Requests summary fragment
├── Flight detail scene
│   └── Flight detail fragment
├── Work Items detail scene
│   └── Work Items detail fragment
└── Pull Requests detail scene
    └── Pull Requests detail fragment
```

One scene represents one renderable screen. Overview and producer detail screens are separate
scenes rather than views derived inside one scene.

This removes the need for:

- `overviewElementIds`;
- generated overview/detail membership;
- scene navigation views for this use case;
- fragment `layoutItems`;
- generic layout-item `role`;
- the layout `preset`; and
- persisted frame sequence values.

## Durable App Snapshot

The local relay stores one latest snapshot per app:

```text
$MRP_HOME/relay/apps/<app-id>/snapshot.json
```

The app ID remains inside the file for readability and path-consistency validation.

```json
{
  "formatVersion": 1,
  "appId": "dev-cockpit",
  "scenes": [
    {
      "id": "scene.overview",
      "label": "Overview",
      "updatedAt": "2026-11-30T05:30:00.000Z",
      "layout": {
        "type": "grid",
        "columns": 2,
        "gap": "medium",
        "overflow": "scroll"
      },
      "style": {
        "surface": "cards",
        "density": "comfortable",
        "accent": "blue",
        "radius": "medium"
      },
      "fragments": [
        {
          "id": "work-items-summary",
          "producerId": "automation.work-items",
          "version": 1,
          "label": "Work Items",
          "lastPublishedAt": "2026-11-30T05:30:00.000Z",
          "lastSuccessfulAt": "2026-11-30T05:30:00.000Z",
          "dataAsOf": "2026-11-30T05:25:00.000Z",
          "status": {
            "state": "ready",
            "observedAt": "2026-11-30T05:30:00.000Z"
          },
          "elements": [
            {
              "id": "work-items.summary",
              "type": "kpi-summary",
              "children": [
                {
                  "slot": "primary",
                  "element": {
                    "id": "work-items.active",
                    "type": "metric",
                    "label": "Active",
                    "value": 12
                  }
                },
                {
                  "slot": "subtitle",
                  "element": {
                    "id": "work-items.new",
                    "type": "text",
                    "content": "4 new work items"
                  }
                },
                {
                  "slot": "description",
                  "element": {
                    "id": "work-items.sprint",
                    "type": "text",
                    "content": "Sprint: Nov 24 - Dec 5"
                  }
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

The file stores the latest canonical state, not an update history or a derived frame.

## Property Responsibilities

### App

`appId` is the local canonical boundary. Two apps may use the same scene ID string, but they
do not share scene state, fragments, consumers, interactions, or durable storage.

No snapshot property references another app or represents cross-app shared state.

### Scene

A scene is one renderable screen inside an app.

| Property    | Purpose                                                   |
| ----------- | --------------------------------------------------------- |
| `id`        | Stable scene identity within the app                      |
| `label`     | Human-readable label used by app-level scene navigation   |
| `updatedAt` | Time of the latest accepted canonical change to the scene |
| `layout`    | Arrangement of scene content                              |
| `style`     | Portable visual intent                                    |
| `fragments` | Independently owned producer contributions                |

`updatedAt` is not domain freshness. Fragment `dataAsOf`, `lastPublishedAt`, and
`lastSuccessfulAt` retain their separate meanings.

### Layout

Layout describes arrangement:

| Property   | Purpose                                                     |
| ---------- | ----------------------------------------------------------- |
| `type`     | `grid`, `stack`, or `columns`                               |
| `columns`  | Requested track count; consumers may reduce it responsively |
| `gap`      | Semantic spacing                                            |
| `overflow` | `scroll`, `collapse`, or `paginate`                         |

Element order comes from the scene's fragment and element order. No independent
`layoutItems`, `span`, `size`, `role`, or `preset` is included until a concrete accepted
design requires it.

### Style

`style` replaces `presentation` and contains appearance only:

- color scheme;
- theme identifier;
- density;
- surface;
- accent; and
- radius.

Viewport and window dimensions are not scene style. The app profile owns the initial window
size, and consumers adapt scene layout to their actual available space. Elements such as a
canvas may still define an intrinsic element-local viewport.

### Fragment

A fragment is one producer's independently replaceable contribution to one scene.

It retains:

- stable fragment and producer identity;
- management label;
- optimistic-concurrency version;
- publication, success, and domain-freshness timestamps;
- operational status; and
- current elements.

Fragments do not contain `overviewElementIds` or `layoutItems`.

## KPI Summary Composite

`kpi-summary` remains a dedicated grounded widget because it communicates a dominant value
with subordinate context. It becomes an explicit composite rather than carrying a
KPI-specific `supportingFacts` array.

The initial accepted slots are:

| Slot          | Cardinality | Intended child             |
| ------------- | ----------: | -------------------------- |
| `primary`     | Exactly one | Dominant metric            |
| `subtitle`    | Zero or one | Short supporting text      |
| `description` | Zero or one | Additional contextual text |

Slots are explicit and order-independent. The KPI renderer maps each slot to its fixed visual
position. Producers do not supply coordinates or nested layout objects.

Only element types whose schema declares `children` are composites. Leaf elements such as
`text`, `metric`, and `table` do not accept children. A child may itself be composite only
when its own element type explicitly supports children.

## Sequence and Version

Live frame `sequence` and durable fragment `version` remain different:

- frame `sequence` orders keyframes and deltas in one live transport stream;
- fragment `version` protects one durable fragment from stale mutation.

The durable snapshot does not persist frame sequence. On restart, the relay loads the latest
canonical state, composes a complete keyframe, and establishes a new live stream sequence.
No frame history is stored.

The local relay now commits through `RelayStateStore`. Its JSON adapter flushes a temporary
file, atomically renames it, flushes the containing directories, and only then installs and
broadcasts the candidate state. If the commit survives but the response does not, a producer
retry is another publication/version; no idempotency key is added for the MVP.

## Implemented App Streaming and Navigation

MRP Desktop opens one WebSocket per app, subscribes to the profile's ordered `sceneIds`, and
keeps one scene state per configured scene. Frames retain `sceneId`, and sequence tracking and
keyframe recovery remain independent per scene.

The app profile owns scene membership, order, and `primarySceneId`. Each scene owns its
human-readable `label`. Desktop renders profile-ordered tabs, starts on the primary scene, and
switches locally without reconnecting or sending a producer interaction event. Inactive
scenes continue receiving updates.

## Current-to-Accepted Mapping

| Current contract                                | Accepted direction                         |
| ----------------------------------------------- | ------------------------------------------ |
| One scene with generated overview/detail views  | Separate overview and detail scenes        |
| `scene.presentation`                            | `scene.style`                              |
| `presentation.size` and `dimensions`            | App-profile window size; no scene viewport |
| Layout `preset`                                 | Removed                                    |
| Fragment `overviewElementIds`                   | Removed                                    |
| Fragment `layoutItems`                          | Removed                                    |
| Layout-item `role`, `size`, and `span`          | Removed until a concrete need exists       |
| KPI `label`, `value`, `unit`, `supportingFacts` | Slot-addressed child elements              |
| Persisted scene/frame sequence proposal         | Latest canonical state only                |

## Implementation Boundary

Implemented:

- breaking protocol and schema migration to `0.2`;
- app-scoped multi-scene subscriptions;
- direct per-scene relay composition;
- Electron scene caching and profile-ordered tabs;
- slot-based KPI rendering and descriptor migration; and
- repository SDK, MCP, tests, and documentation migration.

Deferred:

- snapshot migrations beyond version 1, retention, backup/restore, and hosted database adapters;
- dynamic subscription changes;
- scene deep links and Back history; and
- v0.1 compatibility.

## Related Documentation

- [MRP v0.2 protocol specification](./2026-11-30-mrp-spec-v0.2.md)
- [Simplified Multi-Scene Protocol feature](../features/cross-component/2026-11-30-simplified-multi-scene-protocol/)
- [Durable relay storage](../features/components/mrp-relay/2026-11-12-durable-relay-storage.md)
- [KPI Summary Widget](../features/cross-component/2026-11-12-kpi-summary-widget/)
- [Road map](../planning/2026-11-12-road-map.md)
