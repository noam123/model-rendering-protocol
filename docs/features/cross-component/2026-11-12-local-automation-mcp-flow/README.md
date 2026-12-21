# Local Automation MCP Flow

> Component records: [`mrp-mcp-service`](./mrp-mcp-service/),
> [`mrp-producer-sdk`](./mrp-producer-sdk/), [`mrp-relay`](./mrp-relay/),
> [`electron-sdk`](./electron-sdk/), and
> [`mrp-app-manager-mcp-service`](./mrp-app-manager-mcp-service/).

**Status:** Current MVP focus.

## Purpose

Connect existing automations to the local Electron Cockpit through the native MCP
client/server path while preserving each automation's primary behavior.

## Owner Boundaries

- The automation collects domain data and remains responsible for its existing output and
  notifications.
- `@mrp/mcp-service` exposes `mrp_upsert_scene_fragment` through native MCP discovery.
- `@mrp/app-manager-mcp-service` separately exposes local stdio app-profile authoring tools
  backed by `@mrp/app-manager`.
- `@mrp/producer-sdk` validates fragments and handles authenticated relay publication.
- `@mrp/relay` retains, composes, and delivers scene state.
- `@mrp/electron-sdk` renders the authoritative scene and sends interactions.
- MRP never queries the automation's domain data sources.

## MVP Flow

```text
Local automation MCP client
  -> @mrp/mcp-service
  -> @mrp/producer-sdk
  -> @mrp/relay HTTP fragment ingress
  -> composed scene state
  -> Electron WebSocket consumer
```

The automation publishes only data it already collected. MRP delivery remains additive
and fail-soft: it must not replace or fail the automation's primary outcome.

## Implemented Scope

- Native MCP tool discovery and `mrp_upsert_scene_fragment` invocation.
- Typed fragment validation, relay authentication, bounded retry, and receipt parsing.
- Protocol-native relay fragment ingress with temporary legacy-route compatibility.
- App-scoped producer and consumer resources:
  `PUT /v1/apps/<appId>/scenes/<sceneId>/fragments/<fragmentId>` and
  `WS /v1/apps/<appId>?sceneId=<sceneId>`.
- Relay composition, per-scene reconnect replay, inventory, deletion, and app-scoped
  subscription filtering so identical scene IDs in different apps remain isolated.
- Multi-producer composition, reconnect replay, freshness, operational status, and
  last-known-data retention.
- Electron WebSocket consumption and generic primitive rendering.
- Automation authoring guidance that preserves prompts, schedules, configuration, source
  calls, and existing destinations.
- Required per-integration design clarification, separate from app-settings bootstrap:
  unresolved purpose, summary/detail hierarchy, highlight semantics, and data/capability
  feasibility are resolved before widget selection. The complete design, each target shell,
  and role-to-field mapping require confirmation before publication-prompt changes,
  scene-subscription changes, or previews. Explicit answers are reused; multi-target
  overview/detail is optional, and primary report formatting does not determine Cockpit
  hierarchy.
- Producer-owned business alert confirmation covers None, overlapping-rule precedence,
  placement, clearing, and unavailable data without changing operational failure reporting.
  The widget and alert clarification also applies to non-automation producers without
  creating an automation or requiring a runtime skill invocation.
- Fail-closed reconciliation that records and verifies executable primary behavior separately
  from runtime guardrails and additive MRP instructions.
- Cohesive runtime prompts that express MRP publication as a direct workflow step rather than
  an authorization, setup, or prompt-provenance block.
- Split-scene authoring for representative Cockpit automations: each producer publishes one
  compact KPI-only fragment to the primary Cockpit scene and one read-only table fragment to
  its profile-subscribed detail scene without changing its source collection or report
  behavior.
- Separation of unattended read-only publication from externally visible side effects. The
  scheduled PR notifier owns reporting and MRP publication, while reviewer Teams messages live
  in a manual interactive workflow that obtains explicit approval before reservation or send.
- A root `setup:copilot` command that builds MRP, installs the authoring skill, safely merges
  absolute local MCP registrations, and preserves unrelated host configuration.
- A guided root `setup` command that preserves that registration path, then selects or creates
  a validated local app profile and prints its exact Desktop launch command.
- Copilot-owned stdio child-process lifecycle and fresh-session discovery preflight.

## MVP Acceptance Work

- Connect and run representative local automations through the complete path.
- Confirm successful and failed refresh behavior in Electron.
- Confirm independent fragments compose without one automation replacing another.
- Exercise relay and Electron restart/reconnect behavior.
- Complete an interaction roundtrip through the relay to the owning producer and back.
- Keep domain interaction behavior in the producer automation: MRP transports neutral
  intent, while the producer owns actions such as persisting reordered work-item priority
  or publishing a configured PR review nudge to Teams.
- Review lifecycle hide, restore, and removal as a supporting Cockpit capability.

## Deferred Scope

- Remotely hosted relay and browser consumer.
- Scheduled runners that cannot reach the Mac-local relay.
- Multi-tenant hosted-service controls.
- Durable relay storage beyond process lifetime.
- Automated Agency lifecycle reconciliation and grace policy.

## Configuration

- Local relay and Streamable HTTP MCP transports bind to loopback by default.
- Copilot CLI/App registers the local app-manager and publication services directly in
  `$HOME/.copilot/mcp-config.json`, normally through `npm run setup:copilot`; host-specific
  aliases or wrappers are not trusted until their generated launch commands are verified.
- Copilot spawns both local stdio services and owns their pipes and lifecycle. They are not
  independently started workspace daemons; users start the relay and consumer separately.
- Setup preserves unrelated configuration, existing MRP environment values, and file
  permissions, and fails without replacing malformed configuration.
- Guided setup requires an interactive terminal and fails explicitly instead of inventing a
  profile when input is unavailable. `setup:copilot` remains non-interactive.
- Local registrations execute each built CLI through the active Node executable rather than
  relying on generated JavaScript or npm shim execute permissions.
- MCP configuration changes require a new host session before the tool catalog is evaluated.
- Producer and administrator credentials are distinct.
- Credentials stay in process configuration and never appear in automation prompts or
  renderer JavaScript.
- Automation prompts carry the selected app ID and scene ID as publication data, not as
  credentials or local profile-manager instructions.

## Validation

Setup tests use an isolated Copilot home to cover new configuration, safe merge, stale-entry
replacement, skill installation, relay override, malformed input, and non-local name
collisions. Guided setup tests separately cover valid-profile reuse, manager-backed creation,
defaults, invalid or cancelled input, and unavailable interactive input. The MVP is accepted
when a fresh representative runtime session discovers the MCP tool, a
real local automation publishes its already-collected data, receives a publication receipt,
and the app-scoped composed fragment is visible only in the selected Electron app without
changing the automation's original
behavior or configuration. A settings entry alone does not satisfy discovery validation.

An isolated relay integration test publishes overview and detail fragments over native HTTP,
applies a status-only failure while retaining last-known elements, restarts the durable relay,
and verifies that one app-scoped WebSocket replays both configured scenes.

Authoring-agent [design clarification regression scenarios](../../../../.github/skills/connect-automation-to-mrp/2026-12-13-design-clarification-scenarios.md)
cover new and existing apps, explicit choices, missing history/probabilities, independent
dashboard hierarchy, and the no-mutation confirmation gate. These are stub-tool behavioral
acceptance cases, not evidence of automated agent execution.

The Work Items and Teams Monitor automations have completed live split-scene publication. A
real Flight Control run delivered the Cockpit and detail fragments. Its approved mapping counts
ready-to-advance flights only within SDFV2, MSIT, and WW, excludes WW-100 flights from active
counts, renders one detail row per flight, and includes a compact remaining-bake summary for
the primary rollout environments. Already-collected PR run data was published to
the retained Cockpit and Pull Requests scenes after separating reminder side effects from the
scheduled notifier; the next scheduled notifier run validates automatic refresh of that
read-only mapping.

## Related Documentation

- [Automation integration guide](../../../setup/2026-11-12-automation-integration-guide.md)
- [MCP and MRP boundary](../../../architecture/2026-11-12-mcp-and-mrp.md)
- [Road map](../../../planning/2026-11-12-road-map.md)
- [Minimal lifecycle slice](../2026-11-12-minimal-lifecycle-slice/)
- [Producer-authoritative interactions](../2026-11-12-producer-authoritative-interactions/)
