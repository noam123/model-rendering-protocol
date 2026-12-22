# Additive Automation Integration Guide

This guide defines how an existing automation publishes to MRP without changing its
primary behavior. MRP is an additional output destination, not a replacement for the
automation's current report, notification, or side effect.

> **Critical boundary:** MRP MUST NOT query domain data sources. The automation or
> producer collects and computes its data using existing tools. MRP receives that
> already-collected state and only serializes, validates, composes, relays, and renders
> it.

## Who Uses the Integration Skill

`.github/skills/connect-automation-to-mrp/SKILL.md` is used by the Copilot setup or
automation-authoring agent when a user asks to connect an existing automation to MRP.
It guides a one-time, preservation-safe prompt update; it is not a runtime component.
The same widget and alert-policy clarification also applies to other producer types; their
confirmed mappings belong in producer-owned code or configuration, not a new automation.

### Initial agent setup

Before connecting the first automation, the developer or MRP adopter must make the
`connect-automation-to-mrp` skill available in the Copilot or agent environment that will
perform automation setup:

- the canonical source is `.github/skills/connect-automation-to-mrp/` in this repository;
- install it in the user-level Copilot skills directory so it is available from any
  repository or authoring session:

  ```bash
  mkdir -p "$HOME/.copilot/skills/connect-automation-to-mrp"
  cp -R .github/skills/connect-automation-to-mrp/. \
    "$HOME/.copilot/skills/connect-automation-to-mrp/"
  ```

- start a new agent session after installation so the environment rediscovers user-level
  skills; and
- verify that the agent advertises or can load `connect-automation-to-mrp` before asking it
  to modify an automation.

Global user-level installation is the recommended setup. The project-scoped copy remains
available when an agent runs directly in this repository and is the source to copy again
when the skill changes.

This prerequisite applies to the developer's authoring agent, not to the Electron MRP
consumer. Installing the skill does not configure runtime publication; the automation
environment must also register `@mrp/mcp-service` as described below.

```text
User request
  -> Copilot setup agent
  -> connect-automation-to-mrp skill
  -> select existing app or bootstrap a new app profile
  -> when lifecycle actions are enabled, provision or reuse the app controller
  -> resolve the app's target scene and capabilities
  -> clarify and confirm integration design, every target, and field mapping
  -> verified automation prompt update

Later automation runs
  -> MCP client discovers mrp_upsert_scene_fragment
  -> @mrp/mcp-service
  -> @mrp/producer-sdk
  -> @mrp/relay
  -> Electron consumer
```

The automation never invokes the skill. After setup, it calls the registered MCP tool
directly. The MCP service, relay, and Electron consumer neither load nor depend on the
skill.

## Responsibility Flow

```mermaid
flowchart LR
  subgraph producerDomain["Model / Automation Domain"]
    collect["Collect domain data through existing ECS, ADO, Teams, or API calls"]
    compute["Compute the primary report and normal side effects"]
    serialize["Map the same in-memory result to an MRP fragment"]
    collect --> compute --> serialize
  end

  subgraph mrpDomain["MRP Service Domain"]
    validate["Validate schema and producer ownership"]
    compose["Compose producer fragments and retain last-known state"]
    relay["Publish the canonical scene keyframe"]
    validate --> compose --> relay
  end

  subgraph consumerDomain["Consumer Domain"]
    receive["Receive the scene over WebSocket"]
    select["Select the active view and layout"]
    render["Render semantic primitives with the native design system"]
    receive --> select --> render
  end

  serialize --> validate
  relay --> receive
```

The producer owns domain collection and computation. The MRP service begins at the
already-computed fragment and owns validation, composition, and delivery. The consumer
owns platform-native rendering and user interaction capture. Neither the MRP service nor
the consumer queries producer domain sources.

The `connect-automation-to-mrp` skill is an authoring-time guide, not a runtime transport
dependency.
When local app-profile tools are available, the skill is also the primary orchestration surface
for choosing which MRP app receives the automation. It lists sanitized profile summaries,
offers **Create new app**, and asks app-settings bootstrap questions only for a new profile.
Each integration still requires presentation-design clarification, including in an existing
app. The profile
manager, not the skill or automation prompt, owns local filesystem state and credential
references. The concrete tools are `mrp_list_apps`, `mrp_get_app`, `mrp_create_app`, and
`mrp_update_app`.
Automation environments should register the MRP publication MCP service once and centrally
configure its relay URL and credentials. Authoring environments that support app selection
also register the local app-manager MCP service. Individual workflows publish through the
typed publication tool without embedding endpoints, API keys, or connector setup instructions
in their prompts.

Lifecycle interaction setup adds a separate host-strategy control plane. `app.json` version 2
stores multiple host connections and app-scoped automation bindings that reference a
`hostId`. One MRP app may therefore combine producers from GitHub Copilot, Claude, Codex, or
multiple instances of the same host.

For GitHub Copilot App, setup installs one request-driven agent controller extension package and
creates or repairs one local non-coordinating chat per configured Copilot host connection. The
extension opens an authenticated loopback WebSocket to the embedded automation adapter and
attaches to its exact agent controller session through SDK JSON-RPC over stdio. This is the Copilot
strategy only. Every other automation host requires its own strategy using that host's
supported lifecycle API or bridge and may not need an extension or agent controller session. The
Copilot extension path is planned and is not installed by the current `npm run setup`
implementation.

The accepted setup flow creates 32 cryptographically random bytes per `(appId, hostId)`,
encodes them as 43-character unpadded base64url, and stores the result through the portable
`os-credential://mrp/<appId>/<hostId>` reference. Secret creation is not implemented yet.
The read-only `@mrp/credential-store` resolver uses macOS Keychain, Windows Credential
Manager, or Linux Secret Service according to the current platform. The reference may be
passed to the attach tool, but the resolved secret must never enter a prompt, tool argument,
URL, log, receipt, or profile.

When the relay is cloud-hosted but Copilot is local, the adapter/agent-controller WebSocket
remains local loopback. The adapter establishes a second outbound TLS-authenticated
connection to the cloud relay with a separate credential or identity. Fully cloud-hosted
strategies should prefer workload identity or mTLS instead of reusing the local pairing
secret.

For a local GitHub Copilot CLI/App checkout, run from the repository root:

```bash
npm ci
npm run setup:ghcp
```

The GitHub Copilot flavor builds MRP, installs the authoring skill and agent controller
extension, resolves the absolute Node executable, built CLI, and working-directory paths, and
safely merges the two registrations into `$HOME/.copilot/mcp-config.json`. The extension
package declares its installation identity, and setup atomically replaces that directory so
stale generated files are removed without leaving a partial installation. It preserves
unrelated configuration and existing MRP environment values. `COPILOT_HOME` selects a
non-default Copilot home; an explicit `MRP_RELAY_URL` overrides the relay URL written for the
publication service.

The legacy `setup:copilot` command aliases `setup:ghcp`. Future Claude, Codex, Microsoft 365
Copilot, or other integrations own separate setup flavors and install only their supported
transport or controller components; unsupported flavors are not advertised.

Copilot spawns both local services as MCP stdio children. This is required because the host
must own their stdin/stdout pipes for initialization, discovery, and tool calls. npm workspace
membership controls dependency and script organization only; starting an MCP workspace ahead
in a terminal does not attach it to Copilot. Users start the long-running relay and consumer
separately.

The generated direct entries have this shape and may be configured manually as a fallback:

```json
{
  "mcpServers": {
    "mrp-app-manager": {
      "type": "local",
      "command": "/absolute/path/to/node",
      "args": ["/absolute/path/to/mrp/packages/mrp-app-manager-mcp-service/dist/cli.js"],
      "cwd": "/absolute/path/to/mrp",
      "tools": ["*"]
    },
    "mrp": {
      "type": "local",
      "command": "/absolute/path/to/node",
      "args": ["/absolute/path/to/mrp/packages/mrp-mcp-service/dist/cli.js"],
      "cwd": "/absolute/path/to/mrp",
      "env": {
        "MRP_RELAY_URL": "http://127.0.0.1:47821"
      },
      "tools": ["*"]
    }
  }
}
```

Restart the host after changing MCP configuration. Verify discovery from a fresh session in
the same runtime class that executes the automation. A visible or enabled settings entry is
not sufficient: host-specific aliases may be translated into a wrapper command that cannot
launch the configured child. Prefer direct executable registration, or inspect and test the
exact generated command before relying on a wrapper. The setup command deliberately executes
the built CLIs through Node so transpiled file or npm shim execute permissions cannot prevent
process creation.

The local profile MCP service is `@mrp/app-manager-mcp-service`. It advertises
`mrp_list_apps`, `mrp_get_app`, `mrp_create_app`, `mrp_update_app`,
`mrp_upsert_automation_host`, and `mrp_upsert_automation_binding` over stdio only,
delegates profile operations to `@mrp/app-manager`, and accepts:

- command: `mrp-app-manager-mcp-service`;
- optional `MRP_HOME`: app-profile root, defaulting to `~/.mrp`;

The service is not a standalone daemon in the local reference flow. Copilot launches it when
initializing the configured local MCP server and terminates it according to the host session
lifecycle.

The publication MCP service is `@mrp/mcp-service`. It always advertises
`mrp_upsert_scene_fragment`, delegates relay publication to `@mrp/producer-sdk`, requires
`MRP_RELAY_URL`, and supports local stdio or remote Streamable HTTP. Configure:

- command: `mrp-mcp-service`;
- `MRP_RELAY_URL`: reachable HTTP(S) base URL for the relay;
- `MRP_API_KEY`: producer credential when relay authentication is enabled;
- optional `MRP_CONNECTOR_TIMEOUT_MS`: per-attempt timeout; and
- optional `MRP_CONNECTOR_MAX_ATTEMPTS`: bounded attempt count.

Without `MRP_MCP_PORT`, the local publication service is likewise a Copilot-managed stdio
child. Setting `MRP_MCP_PORT` switches it to the independently hosted Streamable HTTP mode
described below.

For remote registration, configure:

- `MRP_MCP_PORT`: Streamable HTTP listen port;
- `MRP_MCP_HOST`: listen address, defaulting to loopback;
- `MRP_MCP_API_KEYS`: comma-separated inbound MCP bearer credentials.

The service refuses non-loopback HTTP binding without `MRP_MCP_API_KEYS`. Configure the
MCP host with the resulting `/mcp` URL and `Authorization: Bearer <MCP key>`. This
inbound credential is intentionally distinct from outbound relay `MRP_API_KEY`.
Terminate TLS at a trusted reverse proxy or platform ingress; the service itself serves
plain HTTP.

When publication is remote, keep `mrp-app-manager-mcp-service` registered locally for profile
selection and register the authenticated remote publication MCP URL separately. The two
services cannot accidentally exchange responsibilities: the local service has no publication
tool or HTTP mode, and the publication service has no app-profile dependency or tools.

These values belong to host configuration or a secret store, never to the automation
prompt. MCP service registration solves tool discovery; it does not make a loopback relay
reachable from a hosted runner. See [`2026-11-12-mcp-and-mrp.md`](../architecture/2026-11-12-mcp-and-mrp.md) for the complete
architectural boundary.

## Integration Contract

An additive integration must preserve the automation's:

- original instructions and primary output;
- schedule, enabled state, execution mode, model, and workspace configuration;
- existing source-query scope and call budget;
- notification and acknowledgement behavior; and
- success criteria when MRP delivery is unavailable.

Prompt preservation is semantic as well as byte-oriented. Before editing, identify the exact
prompt text that instructs source collection, processing, and the primary output. Runtime
guardrails and approval policy do not constitute a workflow task. If only guardrails remain,
or a pre-integration snapshot shows that the primary task disappeared, stop and repair or seek
confirmation rather than hashing and preserving the incomplete prefix. After updating, verify
that the primary-behavior excerpt remains before the MRP publication step.

Write runtime publication instructions as a concise continuation of the same top-level task.
State the direct `mrp_upsert_scene_fragment` call and deterministic mapping without adding
authorization claims, expanded runtime guardrails, setup commentary, prompt-provenance
language, or references to the authoring skill. Those meta-instructions can resemble embedded
prompt content to a scheduled runner and are unnecessary once the MCP tool is registered.

The MRP addition must:

- accept only data the automation already collected;
- make no calls to ECS, ADO, Teams, databases, or any other domain source;
- publish one stable, producer-owned fragment;
- namespace element IDs under that fragment;
- supply the collection timestamp as fragment `dataAsOf` when available;
- represent source URLs as declarative link values rather than formatted URL strings;
- expose a concise overview element and optional detail elements;
- report sanitized, actionable operational status when publication or a source fails;
- retain last-known fragment data on status-only failures; and
- include an explicit MRP delivery result in the automation's normal output.

## Managed Future-Run Behavior Setup

The authoring skill records the user's persistent-control choice now. Fragment Play is
implemented in the core, relay runtime, and Electron SDK, while packaged host configuration
and app-driven proposal/apply controls remain capability-gated. Setup for an automation that emits
meaningfully ordered data:

1. ask, **“Should changes made in the MRP app update this automation's saved behavior for
   future runs?”**;
2. explain that a change such as Priority to Target Date proposes an exact saved-prompt
   update that requires review and approval;
3. enumerate allowed sort fields, initial sort field, and direction;
4. add a versioned `[MRP_MANAGED_CONFIG_V1]` block during the reviewed, preservation-safe
   prompt update when the user opts in.

Selecting current-view-only behavior creates no producer action or prompt change. Existing
automations without the managed block use a one-time host-authoring proposal; after approval,
later managed changes deterministically patch only the block. The automation prompt must be
updated only through exact reviewed changes.

The managed block does not itself make the current UI interactive. A fragment may advertise
`mrp.automation.run` only when its producer has a configured adapter binding to a supported
host lifecycle client; the Electron consumer will then render Play. Typed actions such as
`workflow.<producer>.set-sort` remain deferred until proposal/apply capabilities are
implemented and negotiated. The UI must not show persistent-setting controls or claim that an
app change updated the prompt before that flow exists. See
[Automation Adapter and Managed Configuration](../architecture/2026-12-16-automation-adapter-and-managed-configuration.md).

## Planned Artifact-Based Task Integration

The historical overlay-only [personal task queue](../features/cross-component/2026-11-12-personal-task-queue/) proposes an
additional, optional output for participating source automations:
`$MRP_HOME/automations/outputs/<automation-id>/latest.md`, with `MRP_HOME` defaulting to
`~/.mrp`. A task-orchestrator automation would read configured latest snapshots instead of
re-querying their source systems, then publish its own latest recommendation artifact and
MRP fragment. The orchestrator ID is its existing automation ID.

This is a planned contract, not an available setup command or artifact MCP tool. Do not
silently add it when connecting an automation today. Adoption must preserve the existing
prompt and configuration guarantees above, include explicit freshness/failure metadata,
and verify that all participating runtimes can access the configured local root.
The orchestrator must not read client-private ordering or ideas. See
[Automation Artifacts and Personal Task State](../architecture/2026-11-12-automation-artifacts-and-personal-task-state.md)
for atomic replacement, snapshot content, and app-local state ownership.

### Current Attention Scheduler Setup Boundary

The [Attention Scheduler roadmap](../planning/2026-11-26-attention-scheduler-roadmap.md)
supersedes that orchestrator/private-queue split for scheduled work. A proposed separate
scheduler setup skill configures structured reporting and optional observation integration;
the existing `connect-automation-to-mrp` remains the authoring guide for independent MRP
outputs. Present one coherent setup experience without conflating these concerns.
Neither setup skill is invoked on each automation run.

At runtime, GHCP reporting agents use already-collected findings to interpret tasks/plans
and call a proposed scheduler ingestion MCP tool directly. Its exact name/schema are open.
Fast verified hooks provide separate lifecycle facts. The scheduler validates explicit
fields/rules without a model, returning accepted/rejected/needsClarification and revision/
delivery receipts. Bounded clarification retries resolve missing required data without
inventing intent or silently accepting partial changes.

Only the scheduler's deterministic presenter maps committed scheduler state to its MRP
fragment through the existing producer path. Reporting agents must not forward scheduler
priorities through a second `mrp_upsert_scene_fragment` pipeline. That existing runtime
tool remains valid for their independently owned primary-report fragments. Preserve all
existing outputs, prompts, schedules, configuration, and collection budgets.

This is planned setup, not commands to run today: no scheduler tool, plugin registration API,
hook configuration, or generic plugin framework is assumed. App hook support does not prove
specific event/display payloads. Observation must not launch work, submit prompts, approve
tools, or mutate sources. See the architecture for
[single publication authority](../architecture/2026-11-23-attention-context-scheduler.md#single-publication-authority).

## Descriptor-Guided Widget Selection

Before widget selection, follow
[Required Design Clarification](../../.github/skills/connect-automation-to-mrp/SKILL.md#required-design-clarification).
App settings and per-integration presentation are separate decisions. Reuse explicit answers;
ask one focused question at a time only for unresolved at-a-glance purpose, summary/detail
hierarchy, exact highlight measure/window/ranking/candidate set, or feasibility with existing
data and consumer capabilities. Never derive Cockpit hierarchy from a table-first primary
report or fabricate missing historical series or probabilities.

Before publication-prompt edits, scene-subscription changes, or preview publication, present
the complete design, every target and authoritative shell, and role-to-field mapping for
confirmation. Generic connection approval or an existing profile is not sufficient. Overview
plus a dedicated detail scene is an offered design, not a requirement for every integration.
See the skill's
[behavioral regression scenarios](../../.github/skills/connect-automation-to-mrp/2026-12-13-design-clarification-scenarios.md).

The integration skill keeps detailed widget definitions under
`.github/skills/connect-automation-to-mrp/references/widgets/` and loads only references that
match the user's requested information hierarchy. Descriptors guide authoring; they are not
runtime tools and do not replace the authoritative TypeScript and Zod contracts in `@mrp/core`.

The authoring agent:

1. compares the request and already-collected result with compatible descriptors;
2. prefers a grounded descriptor and selects directly only when one clearly fits;
3. offers at most three semantically distinct options when the request is ambiguous;
4. uses a native composition descriptor when no grounded element accurately represents the
   requested hierarchy;
5. satisfies the design confirmation gate for every target and role-to-source-field mapping
   before modifying publication prompts or subscriptions or publishing previews; and
6. appends the confirmed primitive or composition and exact mapping so future runs serialize
   deterministically.

No keywords are required. For example, "show one large active count with the new count and sprint
dates below it" maps naturally to the
[KPI Summary descriptor](../../.github/skills/connect-automation-to-mrp/references/widgets/kpi-summary.md).
Equal-weight numeric values map to the
[Metric Group descriptor](../../.github/skills/connect-automation-to-mrp/references/widgets/metric-group.md);
the producer supplies order but no rows, columns, spans, or breakpoints. When no grounded
descriptor fits, the
[Native Composition descriptor](../../.github/skills/connect-automation-to-mrp/references/widgets/native-composition.md)
combines advertised native primitives. There is no unconstrained `custom` element. If the
selected consumer does not advertise a selected primitive, setup offers a supported native
composition; the producer never publishes an unsupported primitive.

## Safe Update Procedure

1. List available app profiles and let the user select one or create a new profile. If profile
   management is unavailable, confirm an explicit app ID and target scene ID and record that
   the MVP fallback was used. A scene ID alone is not a valid publication target.
2. Resolve the selected app's scene and consumer capabilities. Run app-settings bootstrap
   questions only when creating a new profile; always resolve this integration's presentation
   decisions through Required Design Clarification, reusing explicit answers.
3. If the integration enables `mrp.automation.run` or another adapter-routed lifecycle
   action, use trusted app-manager and host-strategy capabilities to:
   - migrate or create the profile as schema version 2;
   - provision or select the host-specific connection;
   - for GitHub Copilot App only, install or verify the request-driven agent controller extension,
     create or repair a local chat with `coordinate_with_creator: false`, verify its reported
     session ID, and verify the authenticated adapter WebSocket health check;
   - when rotating a GitHub Copilot controller, persist and authenticate the replacement before
     archiving the previous controller session;
   - persist the validated connection with `mrp_upsert_automation_host`; and
   - persist a binding keyed by `(appId, producerId)` with
     `mrp_upsert_automation_binding`, the selected `hostId`, saved automation ID, and explicit
     action allow-list.
     If those capabilities are unavailable, report lifecycle control as deferred and continue
     publication-only integration. Do not write profile files or extension directories
     directly.
4. Verify that a fresh representative automation-runtime session discovers
   `mrp_upsert_scene_fragment`. Do not infer discovery from a settings entry alone.
5. Retrieve the complete workflow definition and save the original prompt verbatim.
6. Record a cryptographic hash of the original prompt and capture all workflow
   configuration fields.
7. Identify already-collected data that can populate the requested design. Offer separate
   scenes when an overview and a distinct detailed surface fit; do not require that design.
8. Match the requested hierarchy to supported grounded descriptors, falling back to a native
   composition only when needed. Resolve missing design decisions, then show and confirm the
   complete plan, every target shell, and exact role-to-source-field mapping before any
   publication-prompt edit, scene-subscription change, or preview publication.
9. Choose stable identifiers:
   - `appId`: the selected consumer app namespace;
   - `sceneId`: the scene within that app;
   - `producerId`: the workflow or automation identity;
   - `fragmentId`: a short domain-neutral fragment key;
   - element IDs: `<fragmentId>.<elementName>`.
10. Reuse the target scene's existing label, layout, and style configuration.
    Do not let individual producers independently redefine the scene shell.
11. Append an explicitly delimited MRP section after the original prompt. Never rewrite,
    summarize, or reorder the original instructions.
12. State in the appended section that:

- existing behavior remains primary;
- MRP uses already-collected data;
- MRP must not make or cause any domain-source calls;
- runtime publication calls `mrp_upsert_scene_fragment` directly and never invokes the
  authoring skill;
- MRP failure must not replace or fail the original output; and
- source failures publish fragment-scoped operational status with concise recovery
  guidance.

13. Update only the workflow prompt unless another field was explicitly requested.
14. Retrieve the workflow again and verify:

- the prefix before the MRP delimiter is byte-for-byte identical and has the same
  hash;
- schedule, enabled state, model, mode, and workspace settings are unchanged; and
- the appended identifiers, scene configuration, primitive, and confirmed mapping are correct.

15. After design confirmation, test broker ingestion and consumer delivery independently of
    the real workflow.
16. Trigger the workflow only with explicit approval. Confirm its original result is
    unchanged and MRP appears only as an additional delivery result.

## Fragment Shape

For a broker-composed scene, publish through `mrp_upsert_scene_fragment`:

```json
{
  "scene": {
    "appId": "dev-cockpit",
    "sceneId": "scene.automation-cockpit",
    "label": "Cockpit",
    "layout": {
      "type": "grid",
      "columns": 2,
      "gap": "medium",
      "overflow": "scroll"
    },
    "style": {
      "colorScheme": "system",
      "theme": "mrp.electron.slate",
      "density": "compact",
      "surface": "cards",
      "accent": "blue",
      "radius": "medium"
    }
  },
  "fragment": {
    "fragmentId": "example",
    "producerId": "workflow.example",
    "label": "Example",
    "elements": [
      {
        "id": "example.summary",
        "type": "text",
        "content": "Concise current state",
        "contentType": "text/plain"
      }
    ]
  }
}
```

The app and scene pair is the resource identity. The scene shell above is an MVP
configuration example, not a protocol constant. An integration must use the target scene's
authoritative configuration.

## Failure and Recovery

Known failures should be classified deterministically before any model-assisted
summarization. Useful end-user causes include authentication, authorization, rate
limiting, timeout, and unavailable dependencies.

Status text should explain only what affects freshness, availability, recovery, or
required user action:

```json
{
  "fragmentId": "example",
  "producerId": "workflow.example",
  "label": "Example",
  "status": {
    "state": "error",
    "message": "Example data is temporarily unavailable",
    "detail": "The source throttled the automation. It will retry automatically.",
    "code": "source_rate_limited",
    "retryable": true
  }
}
```

Do not expose stack traces, credentials, raw provider payloads, or sensitive internal
diagnostics. A later successful update with elements and no error status clears the
fragment failure.

## Producer Lifecycle

Automation deletion is not producer failure: a deleted automation cannot publish a final
status or cleanup update. Integrations should declare a stable `producerId` and explicit
automation-platform ownership metadata so a platform-owned reconciler can compare current
automations with relay inventory.

The reconciler may classify fragments as active, disabled, or orphaned, but it must not
infer deletion from producer silence or automatically delete unmatched fragments. Canonical
deletion requires administrator authorization and explicit confirmation. Consumer-local
hide remains reversible and independent of canonical relay state. See
[`2026-11-12-fragment-lifecycle-and-reconciliation.md`](../architecture/2026-11-12-fragment-lifecycle-and-reconciliation.md).

## Integration Review Checklist

- Original prompt prefix hash matches.
- Workflow configuration is unchanged.
- A fresh representative runtime session discovers `mrp_upsert_scene_fragment`.
- The runtime prompt calls the tool directly and does not invoke the authoring skill.
- Existing report, notification, and side effects remain primary.
- No additional source calls are required for MRP.
- Producer and element identifiers are stable and namespaced.
- The publication uses the selected `appId` and `sceneId`.
- Shared scene configuration matches the broker's authoritative shell.
- Success publishes elements; failure publishes scoped status.
- MRP delivery failure is visible but fail-soft.
- Local broker ingestion and connected-consumer delivery are verified.
- For lifecycle-enabled integrations, app-profile version 2 contains the expected controller
  and `(appId, producerId)` binding, extension/session identity and WebSocket health are
  verified, and no plaintext credential or transient runtime field is persisted.
- Real workflow execution is not triggered without approval.

## Gaps

### Copilot Controller Packaging

The agent-controller-session spike proved that an extension can attach to the same visible Copilot
App session, send a programmatic turn, discover native `run_workflow`, and launch a real saved
workflow. The temporary proof bridge was removed. Current setup does not yet install the
production extension, migrate `app.json` to version 2, pair the authenticated WebSocket, or
load app-scoped bindings into the packaged relay. Until those pieces exist, the integration
skill must treat Play as publication UI only unless an injected test strategy is being used.

### Scheduled Runner Reachability

The MVP relay listens on `127.0.0.1:47821`. A loopback address always resolves inside
the caller's own machine, container, or worker environment. A scheduled automation
running in a hosted or isolated runner therefore cannot use that address to reach the
relay process running on the user's Mac.

Local testing proves only that a producer in the same host environment can deliver
through the broker to the Electron consumer. It does not prove that the scheduled
workflow runner shares that network namespace or can reach the relay.

A production integration needs one of these delivery paths:

1. A remotely reachable MRP broker using HTTPS/WSS, authentication, scene-level
   authorization, TLS, replay, and delivery receipts.
2. A local automation agent running beside the loopback relay.
3. A durable external queue or webhook that accepts the scheduled result and is later
   consumed by the local relay.

The remotely reachable authenticated broker is the preferred general architecture.
Until one of these paths exists, scheduled workflow publication to the Mac-local
Cockpit remains unverified even though local HTTP-to-WebSocket delivery works.
