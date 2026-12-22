# Consumer App Profiles

> Component records: [`mrp-app-manager`](./mrp-app-manager/),
> [`mrp-app-manager-mcp-service`](./mrp-app-manager-mcp-service/),
> [`mrp-automation-adapter`](./mrp-automation-adapter/),
> [`mrp-credential-store`](./mrp-credential-store/),
> [`github-copilot`](./github-copilot/),
> [`mrp-mcp-service`](./mrp-mcp-service/), [`mrp-core`](./mrp-core/),
> [`mrp-relay`](./mrp-relay/), [`electron-sdk`](./electron-sdk/), and
> [`desktop-app`](./desktop-app/).

**Status:** Partially implemented. Local profile storage, schema-version-2 parsing with
lightweight version-1 migration, guided setup, stdio authoring tools, MRP Desktop profile
launch with profile-specific runtime isolation, portable local credential resolution, and
atomic GitHub Copilot agent controller extension installation are available. Schema version 2
uses the accepted multi-host shape with validated binding references. Configured GitHub Copilot
host startup attachment after extension-process recycling is implemented. General CLI
administration, credential provisioning, profile synchronization, cold-start activation, and
broader host-connection management remain deferred.

**Owner boundary:** MRP owns the generic profile schema, local profile lifecycle, setup
experience, and official consumer launchers. Renderer SDKs consume resolved options. Custom
products own their source repositories, packaged identity, distribution, and product-specific
extensions.

## User-Visible and Protocol Behavior

A user may create multiple named MRP app profiles without creating multiple source
repositories. Each profile represents one configured consumer experience: its display name,
relay and scene subscriptions, theme, window size, behavior defaults, and local appearance
resources.

Schema version 2 adds an `automation.hosts` collection and app-scoped bindings. Each host
connection has a stable `hostId` and a discriminated host type. A binding maps
`(appId, producerId)` to `hostId`, saved automation ID, and allowed actions. This permits one
MRP app to combine producers from multiple hosts or multiple instances of one host.

The GitHub Copilot host variant stores its current agent controller session, extension identity,
and opaque agent controller credential reference. A recycled extension process reads validated
profiles through `AppProfileManager`, resolves the one host mapped to its exact joined session,
and performs startup attachment. Its physical agent controller session may rotate while the logical host
connection and bindings remain app-scoped. Claude, Codex, and other hosts define separate
validated variants for their own strategies; they are not required to use an agent controller
extension or agent controller session.

The primary setup entry point is the `connect-automation-to-mrp` authoring skill. When a user
connects an automation, the skill presents existing app profiles followed by **Create new
app**. Selecting an existing profile immediately resolves its scene and consumer capabilities.
Selecting **Create new app** starts the minimal bootstrap questions and creates the profile
before connecting the automation.

Repository onboarding also provides `npm run setup`. It preserves the existing Copilot/MCP
registration behavior, lists valid local profiles, and lets the user reuse one or create one
through `AppProfileManager`. It never asks for plaintext credentials and prints the exact
Desktop command for the selected profile. Provider-flavored commands such as
`npm run setup:ghcp` remain non-interactive and do not select or create profiles.

An equivalent CLI remains useful for direct profile administration:

```bash
mrp app create work-cockpit
mrp app run work-cockpit
```

Profile creation does not change an MRP scene or producer automation. The stable profile
`appId` is also the protocol namespace used by producers, relay resources, receipts, and
consumers. A provider setup flavor installs its declared extension into the selected host home
without creating a host connection or granting lifecycle authority. `setup:ghcp` is the
implemented GitHub Copilot flavor, and `setup:copilot` remains its compatibility alias.
Producers publish protocol-owned semantic data to a selected `(appId, sceneId)`;
the remaining profile preferences configure how an official consumer connects to and
presents that data.

## Implemented Scope

- `@mrp/app-manager` defines the version 2 manifest, reads strict version 1 manifests through
  a lightweight in-memory migration, validates filesystem-safe app IDs, derives IDs from
  display names, and owns local list, inspect, create, and update operations.
- Atomically upsert automation host connections and producer bindings under the profile lock,
  reject dangling binding host references, and preserve unrelated hosts and bindings.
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
- Resolve strict `os-credential://mrp/<appId>/<credentialId>` references through macOS
  Keychain, Windows Credential Manager, or Linux Secret Service without logging or persisting
  secret material.
- Resolve the GitHub Copilot flavor's agent controller extension through package metadata and
  atomically replace its extension directory during `npm run setup:ghcp`, removing stale bundle
  files while preserving the previous installation if replacement fails. Other providers own
  separate flavors rather than sharing a hardcoded controller.
- Expose app list/get/create/update plus `mrp_upsert_automation_host` and
  `mrp_upsert_automation_binding` from the dedicated local stdio
  `@mrp/app-manager-mcp-service`.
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

The host-management operations below are accepted design, not current implemented scope.

## Explicitly Deferred Scope

- Generating or maintaining a custom product repository as part of profile creation.
- Packaging, signing, release channels, auto-update, or app-store identity.
- Web and mobile profile launchers before official consumers exist for those targets.
- Synchronizing profiles between machines.
- Storing API keys or other secrets directly in profile JSON.
- General CLI administration beyond guided onboarding, removal, migration beyond schema
  version 1, and stale-lock recovery.
- Credential creation, rotation, deletion, and Desktop relay-credential integration; profile
  launches still require `MRP_API_KEY` when a relay credential reference is present.
- Host-specific provisioning, repair, rotation, runtime startup, and aggregate health
  orchestration.
- GitHub Copilot agent-controller-session creation for the `github-copilot-app` host variant.
- Host-specific provisioning and repair orchestration above the implemented persistence
  tools.

## Architecture Decisions and Safety Constraints

Profiles are runtime configuration, not application source. They therefore belong in a hidden
user configuration namespace such as `~/.mrp/apps`, not in `~/mrp/apps` and not in the MRP
repository. A full custom product remains a separate repository that consumes a renderer SDK.

The explicit `github-copilot-app` discriminator and `agentController` configuration
distinguish this strategy from other agent runtimes. Pre-release `copilot-app`,
`controller.sessionId`, `mrp-controller-extension`, `mrp-copilot-controller-extension`, and
`mrp-github-copilot-controller-extension` values remain read-compatible migration aliases
and are normalized before the app manager writes the manifest.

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

The app manifest is the trusted setup-configuration boundary for lifecycle actions. Relay
`snapshot.json` stores producer-authored rendered state and declared interactions; it MUST
NOT store or infer agent controller sessions, workflow IDs, action allow-lists, or controller
credentials. An interaction is authorized only when both the producer declaration and the
trusted app binding permit it.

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

The accepted version 2 automation section is:

```json
{
  "schemaVersion": 2,
  "automation": {
    "hosts": [
      {
        "hostId": "copilot-primary",
        "type": "github-copilot-app",
        "agentController": {
          "agentControllerSessionId": "875f7e6d-5efa-4a3f-8dcc-03af0a81518d",
          "extensionId": "mrp-github-copilot-agent-controller",
          "credentialRef": "os-credential://mrp/dev-cockpit/copilot-primary"
        }
      }
    ],
    "bindings": [
      {
        "producerId": "workflow.my-work-items-summary",
        "hostId": "copilot-primary",
        "automationId": "d5440903-ee5c-4554-ac57-c075bec0cdff",
        "allowedActions": ["mrp.automation.run"]
      }
    ]
  }
}
```

The full manifest still includes the existing app identity, consumer connection, scenes,
window, appearance, and timestamps. The automation section stores configuration only. It
MUST NOT store WebSocket ports, process IDs, connection status, run IDs, or plaintext tokens.
Bindings are app-scoped even when two apps reuse the same `producerId`. Every binding's
`hostId` must reference one host entry in the same manifest.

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

`MRP_HOME` may override the local manager root. The default is `~/.mrp`. A local credential
value uses the portable `os-credential://mrp/<appId>/<purpose>` form; plaintext credentials
are rejected by the schema. `@mrp/credential-store` maps that reference to macOS Keychain,
Windows Credential Manager, or Linux Secret Service. Relay base URLs use `http://`,
`https://`, `ws://`, or `wss://`.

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
derived defaults, invalid and cancelled input, explicit non-interactive failure, and
provider-flavored non-interactive setup behavior.
Electron SDK coverage additionally verifies canonical grid defaults, responsive conversion,
saved-layout reconciliation, collisions, and malformed stored placement handling.
Protocol and relay coverage also verifies app-scoped publication routes, explicit app identity
in frames and receipts, app-and-scene validation, and isolation when two apps reuse the same
scene and fragment IDs.

Version 2 implementation must add migration coverage, strict controller and binding
validation, duplicate `(appId, producerId)` rejection, opaque agent controller credential
references, atomic session rotation, malformed binding isolation, and preservation of all
version 1 consumer fields.

Live runtime validation launched two Desktop profiles simultaneously against the local relay
and confirmed that both processes remained active with distinct, non-symlinked
`state/electron` directories. The real `dev-cockpit` profile also launched successfully and
created its profile-local Electron state directory.

## Follow-Up

- Add a general administrative CLI and graphical setup surface beyond guided onboarding.
- Add trusted setup operations that create, rotate, and remove local credential-store entries.
- Keep local agent-controller pairing credentials separate from cloud relay credentials.
  Cloud-hosted strategies should prefer workload identity or mTLS and use provider secret
  managers only when a shared secret is unavoidable.
- Implement version 2 app manifests and migration from version 1.
- Add app-manager operations for controller provisioning, health, repair, rotation, and
  producer binding updates.
- Keep generic extension installation separate from app-specific agent controller configuration:
  code is installed once, while session, process, WebSocket, credential, and bindings are per
  app.

See also [Producer-Authoritative Interactions](../2026-11-12-producer-authoritative-interactions/)
for the end-to-end lifecycle command and authoritative publication contract.

- Add explicit schema migrations before introducing manifest version 2.
- Keep the resolved Electron options aligned with
  [Renderer SDK and Desktop App Separation](../2026-11-12-renderer-sdk-and-desktop-app/).
- Keep scene-owned layout and style aligned with the
  [MRP Protocol Specification v0.2](../../../architecture/2026-11-30-mrp-spec-v0.2.md).
