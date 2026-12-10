# Consumer App Profiles

> Component records: [`mrp-app-manager`](./mrp-app-manager/),
> [`mrp-app-manager-mcp-service`](./mrp-app-manager-mcp-service/),
> [`mrp-mcp-service`](./mrp-mcp-service/), [`mrp-core`](./mrp-core/),
> [`mrp-relay`](./mrp-relay/), [`electron-sdk`](./electron-sdk/), and
> [`desktop-app`](./desktop-app/).

**Status:** Partially implemented. Local profile storage, guided setup, stdio authoring tools,
and MRP Desktop profile launch with profile-specific runtime isolation are available. General
CLI administration, credential-store resolution, and profile synchronization remain deferred.

**Owner boundary:** MRP owns the generic profile schema, local profile lifecycle, setup
experience, and official consumer launchers. Renderer SDKs consume resolved options. Custom
products own their source repositories, packaged identity, distribution, and product-specific
extensions.

## User-Visible and Protocol Behavior

A user may create multiple named MRP app profiles without creating multiple source
repositories. Each profile represents one configured consumer experience: its display name,
relay and scene subscriptions, theme, window size, behavior defaults, and local appearance
resources.

The primary setup entry point is the `connect-automation-to-mrp` authoring skill. When a user
connects an automation, the skill presents existing app profiles followed by **Create new
app**. Selecting an existing profile immediately resolves its scene and consumer capabilities.
Selecting **Create new app** starts the minimal bootstrap questions and creates the profile
before connecting the automation.

Repository onboarding also provides `npm run setup`. It preserves the existing Copilot/MCP
registration behavior, lists valid local profiles, and lets the user reuse one or create one
through `AppProfileManager`. It never asks for plaintext credentials and prints the exact
Desktop command for the selected profile. `npm run setup:copilot` remains the non-interactive,
registration-only path.

An equivalent CLI remains useful for direct profile administration:

```bash
mrp app create work-cockpit
mrp app run work-cockpit
```

Profile creation does not change an MRP scene or producer automation. The stable profile
`appId` is also the protocol namespace used by producers, relay resources, receipts, and
consumers. Producers publish protocol-owned semantic data to a selected `(appId, sceneId)`;
the remaining profile preferences configure how an official consumer connects to and
presents that data.

## Implemented Scope

- `@mrp/app-manager` defines the version 1 manifest, validates filesystem-safe app IDs,
  derives IDs from display names, and owns local list, inspect, create, and update operations.
- Provide a testable interactive repository setup that delegates profile listing, validation,
  ID derivation, creation, and persistence to `@mrp/app-manager`.
- Store each profile under `$MRP_HOME/apps/<app-id>`, with `$MRP_HOME` defaulting to
  `~/.mrp`.
- Create `appearance/` and `state/` namespaces for each app while keeping the versioned
  manifest in `app.json`.
- Persist manifests with atomic replacement, serialize concurrent updates with a profile
  lock, reject symlinked profile paths, and report malformed profiles without hiding valid
  profiles.
- Configure display name, purpose, official consumer target, relay base connection,
  credential reference, scene subscriptions, theme ID, and initial window size.
- Expose `mrp_list_apps`, `mrp_get_app`, `mrp_create_app`, and `mrp_update_app` from the
  dedicated local stdio `@mrp/app-manager-mcp-service`.
- Keep `@mrp/mcp-service` publication-only in both stdio and Streamable HTTP modes so a
  remote MCP server never treats its filesystem as the user's local profile store.
- Launch MRP Desktop with `--app-id <app-id>` or `MRP_APP_ID`, resolving the profile before
  Electron startup.
- Apply the profile display name, relay URL, ordered scenes, primary scene, initial window size, and optional
  consumer theme override while retaining environment-only secret injection.
- Persist user-resized window dimensions in profile-isolated Electron state so normal exits and
  later process crashes restore the latest completed resize rather than the profile preset.
- Pass the profile app ID, primary scene ID, and ordered scene IDs to the Electron SDK.
  Desktop connects once through `/v1/apps/<appId>`, subscribes to the configured scenes, and
  validates app and scene scope on received frames.
- Present the profile-ordered scene list as a sticky, vertically scrollable left rail so an
  app can add detail scenes without exhausting horizontal tab width.
- Isolate Electron mutable state under the selected profile's `state/electron` directory.
- Store appearance preferences and managed Dock/menu-bar resources under the selected
  profile's `appearance` directory.
- Isolate consumer-local overview card placements in profile-specific Electron `localStorage`;
  no app-profile schema field or shared relay state is introduced.
- Reject symlinked profile, appearance, state, and Electron user-data directories rather than
  writing through them.

## Explicitly Deferred Scope

- Generating or maintaining a custom product repository as part of profile creation.
- Packaging, signing, release channels, auto-update, or app-store identity.
- Web and mobile profile launchers before official consumers exist for those targets.
- Synchronizing profiles between machines.
- Storing API keys or other secrets directly in profile JSON.
- General CLI administration beyond guided onboarding, removal, migration beyond schema
  version 1, and stale-lock recovery.
- Resolving `credentialRef` values through an operating-system credential store; profile
  launches currently require `MRP_API_KEY` when a credential reference is present.

## Architecture Decisions and Safety Constraints

Profiles are runtime configuration, not application source. They therefore belong in a hidden
user configuration namespace such as `~/.mrp/apps`, not in `~/mrp/apps` and not in the MRP
repository. A full custom product remains a separate repository that consumes a renderer SDK.

The setup system must distinguish three flows:

1. `connect-automation-to-mrp` lists profiles and orchestrates selection or creation while
   preserving the automation.
2. `mrp app create` directly creates a no-code profile for an installed official consumer.
3. A future `mrp app scaffold` creates an external source repository for a custom product.

The profile selects an available consumer target, such as MRP Desktop. It should not expose
an npm package choice as if an SDK were a runtime preference. SDK selection belongs to the
custom-product scaffold flow.

Each profile receives a stable, filesystem-safe app ID. Profile paths must be derived from the
validated ID rather than arbitrary user-provided paths. Managed icon resources are copied into
the profile namespace. Credentials are references to operating-system credential storage and
are never serialized as plaintext profile fields.

The authoring skill never scans or writes the namespace directly. The local app manager owns
validation, persistence, locking, migration, and credential references, and returns sanitized
profile summaries suitable for an app-selection list.

The model does not perform filesystem operations itself. It calls local stdio MCP tools, and
the local `@mrp/app-manager-mcp-service` process invokes `@mrp/app-manager`.
`@mrp/mcp-service` has no app-manager dependency and advertises only publication tools in both
of its transport modes. An authoring environment registers the local profile service alongside
either a local stdio or remote HTTP publication service.

The profile's stable `appId` is protocol-visible because it namespaces relay resources. Other
profile-local preferences remain outside the MRP protocol. Scene layout and style
remain producer-authored protocol state; user theme, window, and application preferences remain
consumer-owned overrides with explicit precedence rules.

For any scene using customizable fragment cards, saved consumer-local placement overrides the
responsive default for first render, reset, and newly published fragments. See
[Consumer-Local Dashboard Layout](../2026-11-12-consumer-local-dashboard-layout/).

Relay state, consumer registration, fragment ownership, inventory, deletion, keyframe replay,
and interactions are scoped by `(appId, sceneId)`. The same `sceneId` under two app IDs MUST
not share fragments, consumers, or receipts. Hosted deployments will require tenant identity
above `appId`; that is outside the local MVP.

## Configuration and Operational Requirements

A profile namespace is expected to contain:

```text
~/.mrp/apps/<app-id>/
  app.json
  appearance/
    dock.png
    tray.png
  state/
```

`app.json` requires a schema version and stable app ID so migrations are explicit. The launcher
must resolve the profile before Electron becomes ready, then isolate the profile's user-data
path or pass profile-specific settings paths to the SDK. Concurrently running profiles must
not share mutable appearance, window, or renderer state.
This isolation includes overview grid preferences keyed by app, scene, and fragment identity.

The historical overlay-only [personal task queue](../2026-11-12-personal-task-queue/) proposes a host-managed
`state/widgets/<scene-id>/<fragment-id>/state.json` namespace for user ordering and local
tasks. This path is not implemented yet and does not replace existing `state/electron`
storage. Shared automation snapshots belong outside app profiles at
`$MRP_HOME/automations/outputs/<automation-id>/latest.md`; the orchestrator must not read
app-local task state. See the
[artifact and state design](../../../architecture/2026-11-12-automation-artifacts-and-personal-task-state.md).

Current [Attention Scheduler](../../../architecture/2026-11-23-attention-context-scheduler.md)
instead owns its task/context and scheduling overrides in an optional application module,
outside profile management. Its candidate SQLite store does not replace `app.json`,
configuration JSON, Electron state, or local layout preferences. No global migration or
profile-manager task database is implied.

`MRP_HOME` may override the local manager root. The default is `~/.mrp`. A credential value
must be an opaque credential-store URI such as `keychain://...`; plaintext credentials are
rejected by the schema. Relay base URLs use `http://`, `https://`, `ws://`, or `wss://`.

Launch a configured profile with:

```bash
npm start --workspace @mrp/desktop-app -- --app-id dev-cockpit
```

This command resolves and loads an existing manifest; it never creates a profile.
`MRP_APP_ID=dev-cockpit` is the equivalent environment form. `--app-id` takes precedence when
both are present. Profile connection, scene, window, and theme settings take precedence over
the legacy connection and widget-size environment values. `MRP_API_KEY` and
`MRP_ADMIN_API_KEY` remain launch-time secret inputs and are never copied into `app.json`.

Consumer initial window size is `small`, `medium`, or `large` and resolves to native window
bounds on first launch. A completed user resize is written atomically under the profile's
Electron state and takes precedence on later launches, clamped to the current primary display.
MRP v0.2 has no scene viewport or size property; scenes contain appearance-only style, and the
renderer responds to its actual available space.
App selection is the first question. Existing profiles skip bootstrap questions. A new profile
asks one question at a time for display name and purpose, installed consumer target, native
window size, and only then non-default theme, appearance, relay, or scene choices when needed.

## Validation Coverage

Automated coverage verifies create/list/read/update/resolve round trips, ID derivation,
path-traversal and managed-directory symlink rejection, duplicate IDs, malformed manifests,
plaintext-secret rejection, credential references, scene-subscription invariants, concurrent
update serialization, native MCP discovery and invocation, app-only stdio operation,
publication-only HTTP operation, profile launch option resolution, isolated user-data paths,
profile-managed appearance paths, and consumer theme precedence.
Repository setup coverage verifies existing-profile reuse, manager-backed creation with
derived defaults, invalid and cancelled input, explicit non-interactive failure, and continued
registration-only `setup:copilot` behavior.
Electron SDK coverage additionally verifies canonical grid defaults, responsive conversion,
saved-layout reconciliation, collisions, and malformed stored placement handling.
Protocol and relay coverage also verifies app-scoped publication routes, explicit app identity
in frames and receipts, app-and-scene validation, and isolation when two apps reuse the same
scene and fragment IDs.

Live runtime validation launched two Desktop profiles simultaneously against the local relay
and confirmed that both processes remained active with distinct, non-symlinked
`state/electron` directories. The real `dev-cockpit` profile also launched successfully and
created its profile-local Electron state directory.

## Follow-Up

- Add a general administrative CLI and graphical setup surface beyond guided onboarding.
- Resolve supported `credentialRef` schemes through operating-system credential stores.
- Add explicit schema migrations before introducing manifest version 2.
- Keep the resolved Electron options aligned with
  [Renderer SDK and Desktop App Separation](../2026-11-12-renderer-sdk-and-desktop-app/).
- Keep scene-owned layout and style aligned with the
  [MRP Protocol Specification v0.2](../../../architecture/2026-11-30-mrp-spec-v0.2.md).
