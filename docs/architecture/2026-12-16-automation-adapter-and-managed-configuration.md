---
title: "Automation Adapter and Managed Configuration"
description: "How MRP routes automation lifecycle actions and safely proposes persistent automation behavior changes."
---

# Automation Adapter and Managed Configuration

**Status:** First Play vertical slice and app-profile version 2 manifest parsing are
implemented. A GitHub Copilot agent-controller-session proof confirmed same-session SDK attachment,
programmatic turns, native `run_workflow` availability, and a real saved-workflow launch. The
multi-host profile shape described below replaces the initial single-controller v2 draft and
is implemented with strict host and binding-reference validation. The Copilot extension
package provides request-driven activation and agent-controller-session identity verification.
The packaged relay now discovers every valid app profile, starts each configured GitHub
Copilot controller server, and composes app-and-host-scoped routing without coupling one
relay process to one app. Invalid profiles and per-app runtime failures are reported without
disabling healthy apps or core relay service. Host
provisioning/repair, other host strategies, and managed configuration remain planned. Live
packaged Play acceptance completed on 2026-12-21 through request-driven extension activation,
platform credential resolution, authenticated pairing, native `run_workflow`, correlated
acceptance, and later producer-authoritative publication.
**Primary feature:** [Producer-authoritative interactions](../features/cross-component/2026-11-12-producer-authoritative-interactions/).

## Purpose

MRP consumers need two distinct producer-facing capabilities:

1. start an existing automation through a standard `mrp.automation.run` action; and
2. propose a typed persistent behavior change, such as changing future work-item sorting.

Neither capability makes the relay an automation host or an LLM client. MRP validates and
routes intent. An automation adapter invokes the owning host's lifecycle or authoring API,
and the automation remains authoritative for domain collection, side effects, configuration,
and later fragment publication.

## Deployment Shape

The automation adapter is a logical module with optional process separation. For the local
MVP, the relay imports `@mrp/automation-adapter` in-process. GitHub Copilot App lifecycle
control is not a direct adapter SDK call: an app-scoped agent controller extension bridges the
adapter to one visible agent controller session.

```mermaid
flowchart LR
  app["MRP Desktop"]

  subgraph relayProcess["MRP relay process"]
    relay["Relay core"]
    adapter["Automation adapter runtime"]
    registry["App-scoped binding registry"]
    strategy["Host strategy selected by hostId"]
    relay --> adapter
    adapter --> registry
    adapter --> strategy
  end

  subgraph copilot["GitHub Copilot App"]
    extension["MRP agent controller extension process"]
    controller["App-scoped agent controller session"]
    workflow["Saved automation execution session"]
    extension <-->|"SDK JSON-RPC over stdio"| controller
    controller -->|"native run_workflow"| workflow
  end

  otherHost["Claude, Codex, or another automation host<br>Native lifecycle API or host-specific bridge"]

  app <-->|"existing app WebSocket"| relay
  strategy <-->|"authenticated loopback WebSocket"| extension
  strategy -.->|"host-specific lifecycle contract"| otherHost

  style app fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style relay fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style adapter fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style registry fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style strategy fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style extension fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style controller fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style workflow fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style otherHost fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
```

The Copilot extension initiates the loopback WebSocket to the adapter. The adapter does not
expose the Copilot SDK directly and does not create or recreate saved automation prompts. The
extension process is session-scoped. The app profile retains the Copilot host connection and
bindings needed to reconnect when the relay restarts or Copilot recycles the extension process
while retaining the controller session.

The agent controller extension is **only the GitHub Copilot App strategy**. It is not a universal
automation-host bridge. Claude, Codex, and every other automation host require a separate
strategy that uses that host's supported lifecycle surface. A strategy may call a direct API,
use an SDK, or require its own local bridge; it does not need an extension or controller
session unless the host's lifecycle model requires them. All strategies implement the same
host-neutral adapter contract and return the same sanitized MRP lifecycle result.

When relay and automation host cannot reach each other directly, the same adapter contract
can run as a separate local agent or cloud service. Process placement must not change event
schemas, app-scoped bindings, authorization, or result semantics.

| Relay | Automation host | Adapter and controller deployment                                                   |
| ----- | --------------- | ----------------------------------------------------------------------------------- |
| Local | Local Copilot   | Adapter embedded in relay; extension connects over authenticated loopback WebSocket |
| Local | Cloud           | Embedded strategy calls a supported cloud lifecycle API                             |
| Cloud | Local Copilot   | Local adapter/extension pair connects outbound to the cloud relay                   |
| Cloud | Cloud           | Cloud adapter service or sidecar                                                    |

## Adapter and Strategy Boundary

One adapter runtime serves multiple apps and producers. It does not create one process or LLM
client per automation. Bindings are keyed by `(appId, producerId)` so two apps may use the
same producer identifier without sharing lifecycle authority.

Each producer binding maps a stable `producerId` to one configured host connection and
automation identifier:

```json
{
  "appId": "dev-cockpit",
  "producerId": "workflow.my-work-items-summary",
  "hostId": "copilot-primary",
  "automationId": "d5440903-ee5c-4554-ac57-c075bec0cdff",
  "allowedActions": ["mrp.automation.run", "workflow.my-work-items-summary.set-sort"]
}
```

The action list is an allow-list, not a generic execution surface. A strategy invokes the
host's supported automation API. It must not recreate an automation by sending its prompt to
a raw model because that would bypass saved tools, permissions, model, schedule, workspace,
destinations, and host lifecycle.

The adapter runtime owns:

- the authenticated relay connection or in-process routing interface;
- producer registration and binding lookup;
- strategy selection by automation host;
- action allow-list and typed-payload validation;
- `eventId` deduplication and correlation;
- host lifecycle and authoring API calls;
- revision-checked proposal application; and
- sanitized results and audit records.

The relay core remains host-neutral. Host-specific code lives behind
`AutomationHostStrategy` implementations. The Copilot agent-controller-session strategy is one
implementation; direct Claude or Codex lifecycle clients and future host-specific bridges are
separate implementations selected through the binding's `hostId`.

The current implementation provides the in-process adapter, producer bindings, strict
`mrp.automation.run` payload validation, full interaction-identity deduplication, and a
`GitHubCopilotAutomationStrategy` over `AgentControllerCommandExecutor`
(`packages/mrp-automation-adapter/src/automation-adapter.ts`,
`packages/mrp-automation-adapter/src/agent-controller/agent-controller-command-executor.ts`,
`packages/mrp-automation-adapter/src/automation-hosts/github-copilot/github-copilot-automation-command.ts`,
`packages/mrp-automation-adapter/src/automation-hosts/github-copilot/github-copilot-automation-strategy.ts`).
The executor owns a typed command-factory map and creates a fresh command for each execution.
The GitHub Copilot command translates the host-neutral run request into the restricted
controller payload. The authenticated server owns the socket, command correlation, expiry,
and pending receipt state through generic `sendCommand()` rather than host-specific business
methods. The reusable runtime is published as `@mrp/automation-adapter` and imported by
`@mrp/relay` for local in-process composition. Adapter bindings are keyed by
`(appId, producerId)`, while host strategies are keyed by `(appId, hostId)`, preventing
authority collisions across apps or multiple Copilot accounts. Packaged startup enumerates
valid profiles through `AppProfileManager`, resolves each host's opaque credential reference,
starts its controller server, and composes the command executor, factory, strategy, and
producer bindings through
`packages/mrp-relay/src/automation/automation-runtime-manager.ts`. Startup is transactional
within one app: a later host failure stops prior servers from that app, records a sanitized
failure, and continues loading unrelated apps.

Bindings are not frozen at relay startup. Before each new automation interaction, the relay
reloads the requesting app's validated profile bindings and atomically replaces only that
app's adapter entries. Existing controller servers, authenticated sockets, strategies, and
other apps remain untouched. A scoped reload endpoint provides an explicit consumer fallback;
configuration reload never invokes an automation.

## App-Scoped Controller Configuration

The accepted local configuration source is version 2 of the app profile manifest:

```text
$MRP_HOME/apps/<appId>/app.json
```

```json
{
  "schemaVersion": 2,
  "appId": "dev-cockpit",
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

`automation.hosts` is a discriminated union of configured host connections. `hostId` is
unique within the app and lets one app combine automations from different hosts or multiple
instances of the same host. Every binding references an existing `hostId`; `producerId`
remains unique within the app.

The first v2 draft used one `automation.controller`; the implemented schema now uses this
multi-host shape. The first implemented host variant is `github-copilot-app`. Its session ID
identifies the current physical agent controller session for that app and host connection.
Repair or rotation atomically replaces the stored session ID. Future host variants define
only the configuration required by their own strategy.

Profiles using the pre-release `copilot-app` discriminator or the historical
`mrp-controller-extension`, `mrp-copilot-controller-extension`, and
`mrp-github-copilot-controller-extension` logical extension IDs are accepted as migration
aliases. The pre-release `controller.sessionId` shape is also accepted. The app manager
normalizes them to `github-copilot-app`, `agentController.agentControllerSessionId`, and
`mrp-github-copilot-agent-controller` before returning or persisting the profile.

The manifest stores only opaque credential references. Controller endpoints are derived from
the app ID, host ID, and configured relay origin; WebSocket ports, process IDs, connection
status, run IDs, and plaintext tokens MUST NOT be serialized in the app profile.

## Credential and Deployment Authentication

`credentialRef` is a locator, not a credential value. The portable local form is:

```text
os-credential://mrp/<appId>/<hostId>
```

The resolver maps that reference to the current user's native credential store:

| Platform | Local backing store                                                    |
| -------- | ---------------------------------------------------------------------- |
| macOS    | Keychain                                                               |
| Windows  | Credential Manager generic credentials, protected for the current user |
| Linux    | Secret Service-compatible store such as libsecret                      |

Trusted setup generates 32 cryptographically random bytes, encodes them as 43-character
unpadded base64url, and writes that app-and-host-specific secret to the store. The adapter and
agent controller independently resolve the same reference. The reference may cross setup/tool
boundaries because it contains no secret, but it MUST NOT contain userinfo, query parameters,
fragments, or sensitive labels. The resolved secret MUST NOT enter `app.json`, prompts, tool
arguments, logs, receipts, URLs, or protocol messages. WebSocket pairing uses a short-lived
nonce and HMAC-SHA-256 proof rather than transmitting the secret.

The local GitHub Copilot bootstrap accepts only
`os-credential://mrp/<appId>/<hostId>` and the app-and-host-scoped numeric-loopback
`ws://127.0.0.1:<port>/v1/apps/<appId>/automation-hosts/<hostId>/agent-controller`
or IPv6 equivalent. The pre-release unscoped `/agent-controller` path is no longer accepted.
`@mrp/credential-store`
resolves the reference through the current OS store. Attach fails with sanitized codes when
the entry is missing, invalid, or unavailable, and keeps both bootstrap values and the
resolved secret out of the model receipt. The adapter then issues a short-lived random
challenge bound to app, host, and controller-session identity. The extension proves possession
with HMAC-SHA-256 and requires a matching acceptance before attach succeeds. Credential
provisioning remains deferred. Packaged startup prints only the app ID, host ID, controller
session ID, extension ID, credential reference, stable relay-owned endpoint, and bounded health state;
it never prints the resolved pairing secret.

Cloud placement creates separate trust boundaries:

| Deployment                                                 | Authentication boundary                                                                                           |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Local relay and local agent runtime                        | OS credential store protects the loopback adapter/agent-controller pairing                                        |
| Cloud relay and local agent runtime                        | The local pairing remains loopback; the local adapter uses a separate outbound TLS-authenticated cloud connection |
| Cloud adapter and cloud agent runtime                      | Prefer workload identity or mTLS; use a cloud secret manager only when a shared secret is unavoidable             |
| Local agent runtime connecting directly to a cloud adapter | Use `wss://` and short-lived user/workload credentials, never the local pairing secret                            |

Cloud authentication is expected to evolve into a discriminated strategy configuration, such
as `shared-secret`, `workload-identity`, or `mtls`. Provider-native implementations may use
Azure Managed Identity and Key Vault, AWS IAM and Secrets Manager, or GCP workload identity
and Secret Manager. These are future host/deployment strategies, not accepted
`credentialRef` schemes in the local bootstrap.

Relay `snapshot.json` files remain producer-authored canonical rendering state. They may
contain `producerId` and declared interactions, but they never grant lifecycle authority,
bind a workflow, or store agent controller credentials. A Play request succeeds only when both the
producer-authored declaration and the trusted app-profile binding permit the action.

## GitHub Copilot Agent Controller Extension

`@mrp/github-copilot-agent-controller` is the GitHub Copilot App runtime bridge, not the
generic implementation for other automation hosts. Its distributable contains an
`extension.json` request-driven activation manifest and an extension entry module. The code
is installed once in a user's Copilot extension namespace, while each configured Copilot host
connection owns a separate agent controller session, extension process instance, authenticated
WebSocket, and agent controller credential.

The extension:

- registers the narrow setup/health tool `mrp_github_copilot_agent_controller_attach`;
- calls SDK `joinSession()` to attach to the exact agent controller session that launched it;
- opens and maintains the app-specific authenticated WebSocket to the adapter;
- never calls ADO, Teams, another domain source, or the MRP publication path.

The physical controller should be a non-coordinating background chat. GitHub Copilot does not
offer a silent SDK message option, so the controller performs only the launch turn and never
uses periodic model-mediated inspection turns.

The implemented lifecycle command path:

- validates versioned agent controller command envelopes;
- translates only registered lifecycle operations into constrained `session.sendAndWait()`
  turns; and
- returns correlated, sanitized launch receipts.

During an active control turn, the extension's SDK hooks authorize exactly one
`run_workflow` call whose `workflow_id` equals the validated command's automation ID. Any
other tool, workflow ID, extra tool argument, or repeated invocation is denied. The command
is accepted only after the authorized tool completes successfully and the controller returns
bounded run and execution-session identifiers. The extension then uses serialized,
publication-driven lifecycle tracking: it emits `running`, waits without a model turn for a
newer owned fragment publication, and emits `timed_out` after 30 minutes if no publication
arrives. This avoids repeated controller-session notifications and AI/tool consumption.

The attach bootstrap validates the app-scoped numeric-loopback adapter endpoint and matching
`os-credential://mrp/<appId>/<hostId>` reference, then resolves the local credential before
opening the WebSocket. Neither bootstrap value, the secret, nonce, nor HMAC proof appears in
the sanitized model-facing receipt. The app-and-host-scoped path is hosted on the relay's
fixed loopback listener. After requested attachment, the client retries dropped connections
with capped backoff for the lifetime of the controller process, so relay restarts require no
new controller-session turn. When Copilot recycles the process but retains the controller
session, the replacement resolves the one validated profile host mapped to its exact
SDK-joined session and performs startup attachment without another model-mediated turn. No match remains
inactive, while multiple matches fail closed. Ports and connection state are never persisted
in `app.json`.

The implemented version 1 agent controller command envelope contains only:

- connection-bound `appId`, `hostId`, and `agentControllerSessionId`;
- a transport `commandId`, original interaction `eventId`, and expiry deadline; and
- the typed `run_automation` operation with `producerId`, `automationId`, `sceneId`,
  `fragmentId`, the fragment `targetVersion`, and optional constrained manual reason.

The correlated receipt is strictly one of `accepted`, `rejected`, or `failed`. It may include
bounded run/session identifiers or a deterministic sanitized code and detail. Credentials,
credential references, endpoints, arbitrary prompts, shell commands, and tool instructions
are not envelope fields.

Request-driven activation means ordinary Copilot sessions may discover the attach-tool
metadata but do not initially start an extension process or WebSocket unless the tool is
admitted. Once a controller session has an approved profile mapping, a replacement extension
process may read that validated mapping through `AppProfileManager` and perform startup
attachment. App setup creates or repairs the selected Copilot host connection and invokes the
attach tool for requested attachment.
Connecting a later Copilot automation may reuse that host connection; connecting an
automation from another host provisions or selects that host's own strategy configuration.

## Run Automation

`mrp.automation.run` is the standard automation lifecycle action. It means only:

> Start the owning producer's existing saved automation.

It is not a generic command executor and accepts no arbitrary prompt or tool instructions.
A constrained payload may record a manual trigger reason:

```json
{
  "action": "mrp.automation.run",
  "payload": {
    "reason": "manual"
  }
}
```

The fragment must advertise the action before a consumer displays a Play control. The relay
validates the action against the fragment declaration and producer binding before routing it.

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant C as MRP consumer
  participant R as MRP relay
  participant A as Automation adapter
  participant E as Controller extension
  participant H as Copilot agent controller session
  participant P as Producer automation

  U->>C: Click Play on a producer widget
  C->>R: interaction_event(mrp.automation.run, fragmentId, eventId, baseSequence)
  R->>R: Validate app, scene, fragment ownership, declaration, allow-list, and sequence
  R->>A: Route validated app and producer interaction
  A->>A: Resolve appId and producerId binding, then deduplicate eventId
  A->>E: Versioned run command over authenticated WebSocket
  E->>H: Restricted session.sendAndWait turn over SDK stdio
  H->>P: Native run_workflow(automationId)
  P-->>H: Run ID and execution session ID
  H-->>E: Structured launch receipt
  E-->>A: Correlated WebSocket response
  A-->>R: event_result accepted
  R-->>C: Run accepted
  E-->>R: Authenticated running status
  R-->>C: automation_run_status(running)
  P->>R: Publish status or next authoritative fragment through the normal publication path
  R-->>C: Broadcast canonical frame
  R->>E: stop_monitoring after matching newer publication
```

`event_result: accepted` means the host accepted the run request, not that the automation
completed successfully. Execution and publication are separate axes:

- an accepted launch includes the bounded producer, run, execution-session, and target-version
  receipt used by the consumer to establish immediate `running` state;
- GitHub Copilot execution status reports `running` after launch and `timed_out` only when
  the 30-minute publication window expires;
- publication remains `awaiting update` until the same fragment publishes a version greater
  than the captured `targetVersion`, then becomes `updated`.

Publication is terminal for the MRP lifecycle while execution status is `running`. The relay
immediately restores the consumer's Play affordance and
sends a typed, non-model `stop_monitoring` command for the exact execution session. The
controller cancels its bounded timeout without starting another turn. This does not assert that
the host automation has ended; it records only that its MRP publication responsibility completed.

`timed_out` means only that no matching publication arrived within 30 minutes. A producer
status-only `loading`, `degraded`, or `error` publication may retain last-known elements while
reporting domain state. The consumer labels those received terminal outcomes separately from
success; an error publication is labeled `Producer reported error` so it is not mistaken for
an MRP transport failure. Complete publication silence is reported as `Update not received`;
its exact transport or producer cause remains unknowable without an out-of-band delivery
result.

Real execution cancellation is deferred. `run_workflow` creates an independent workflow
session and the current host exposes no supported cancellation operation to the controller.
The consumer therefore shows a disabled busy indicator until the execution/publication
lifecycle reaches a terminal state. The same MRP-observed lifecycle state drives a busy
indicator on the corresponding scene-navigation tab so activity remains visible while another
scene is selected. An overview-originated run keeps its source widget busy but resolves the tab
indicator through the existing unique producer-to-detail-scene mapping; when that mapping is
missing or ambiguous, the source scene remains the safe fallback.
Because one app-profile binding identifies lifecycle authority by `(appId, producerId)`, the
consumer also treats active Play state as producer-scoped. Every overview or detail fragment
owned by that producer reflects the same active run and disables its Play control, regardless
of which fragment submitted the request.

Scheduler-originated runs remain outside that lifecycle boundary. The current GitHub
Automation surface can read a task only after its task identifier is known; it does not expose
a reliable automation-to-active-task feed for scheduled launches. MRP therefore does not
infer scheduler activity from session listings and cannot prevent a manual MRP launch from
overlapping an otherwise invisible scheduled run. Host-native observation remains deferred
until the host provides an authoritative subscription or active-run query.

The Electron consumer keeps an interaction pending for 125 seconds, covering the controller's
120-second command lifetime plus transport allowance. While pending, Play shows a spinner and
the explicit `Sending run request` phase. An accepted receipt becomes `Run accepted` briefly;
later authenticated lifecycle messages drive an explicit execution indicator, while the
independent publication indicator remains pending until a newer matching fragment version
is applied.

The relay exposes a read-only app-scoped automation-host status resource at
`GET /v1/apps/<appId>/automation-hosts`. It returns only host ID, bounded controller health
state, and optional authentication timestamp. The Electron main process polls this resource
with the configured consumer credential and renders relay/controller connectivity in the app
navigation. Pairing secrets, controller session IDs, endpoints, raw errors, and run identifiers
are not exposed to the renderer.

## Managed Automation Configuration

Persistent behavior changes use typed producer actions, not a generic `mrp.modify` command.
For example:

```json
{
  "action": "workflow.my-work-items-summary.set-sort",
  "payload": {
    "field": "targetDate",
    "direction": "ascending"
  }
}
```

The action maps to a registered handler and versioned authoring template. Raw user text is
not interpolated. The handler validates enum values, loads the current automation definition,
and either patches an existing managed configuration block or proposes a one-time migration.

### New automations

When an automation produces ordered data and the user wants future app changes to alter
future runs, setup asks:

> **Should changes made in the MRP app update this automation's saved behavior for future
> runs?**

Help text:

> For example, changing "Sort by Priority" to "Sort by Target Date" would propose an update
> to the automation's saved prompt. You will review and approve the exact change before it
> is applied.

Options:

- **Yes—allow reviewed app changes to update future automation runs**
- **No—keep app changes local to the current view**

The question is asked only when the automation emits meaningfully ordered data, supported
fields can be enumerated, and persistent control is useful. Setup also asks for the allowed
sort fields, initial field, and direction, then writes a managed block:

```text
Follow the MRP-managed configuration for sorting. This block is authoritative for the
settings it contains.

[MRP_MANAGED_CONFIG_V1]
{
  "schemaVersion": 1,
  "producerId": "workflow.my-work-items-summary",
  "sort": {
    "field": "priority",
    "direction": "ascending",
    "allowedFields": ["priority", "targetDate", "createdDate"]
  }
}
[/MRP_MANAGED_CONFIG_V1]
```

### Existing automations

If the managed block exists, the adapter parses and deterministically patches its JSON,
generates the exact diff, and requests approval.

If no block exists, the adapter falls back to a versioned authoring-request template. It
sends the current definition and typed semantic change to the host's automation-authoring
session with preservation constraints. The host proposes adding the authoritative instruction
and managed block. The adapter returns the exact proposal without saving it.

```mermaid
flowchart TD
  event["Typed configuration interaction"] --> read["Read prompt and revision"]
  read --> exists{"Managed block exists?"}
  exists -->|"Yes"| patch["Deterministically patch managed JSON"]
  exists -->|"No"| template["Build controlled migration request"]
  template --> author["Host automation-authoring session"]
  author --> proposal["Proposed prompt and managed block"]
  patch --> diff["Exact diff"]
  proposal --> diff
  diff --> review["User review"]
  review -->|"Approve"| apply["Version-checked apply"]
  review -->|"Reject"| discard["Discard proposal"]

  style event fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style read fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style exists fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style patch fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style template fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style author fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style proposal fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style diff fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style review fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style apply fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
  style discard fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
```

The first approved migration introduces the managed block. Later changes are deterministic
and do not require an authoring-model turn.

## Two-Phase Approval

Persistent automation changes are always proposal-then-apply:

1. validate typed intent and current automation revision;
2. produce a complete proposed definition and exact diff;
3. show the proposal to the user;
4. apply only the reviewed proposal after explicit approval;
5. compare-and-set against the expected revision; and
6. reject stale proposals rather than regenerating or silently merging them.

Approval applies the already-reviewed proposal. It must not invoke the authoring model again.
The exact protocol representation for proposal and apply messages remains implementation work.

## Local and Persistent Sorting

Consumer-local sorting and producer behavior changes are separate:

- **Current view only:** the consumer stores a local table preference. No producer event,
  prompt change, or new automation run occurs.
- **Future automation runs:** a typed producer action proposes a managed configuration update
  through the two-phase flow.

Reordering rows is not the first acceptance case for regenerating, stateless automations.
Domain reorder is appropriate only when a producer owns durable order or can persist the
change to its source. `mrp.automation.run` is the first end-to-end interaction target.

## Security and Safety

- Never accept arbitrary prompt text, shell commands, tool instructions, or destinations in
  an interaction payload.
- Require the action to be declared by the fragment and allowed by the producer binding.
- Authenticate producer bindings; one adapter credential must not claim unconfigured
  app and producer IDs.
- Resolve lifecycle authority from trusted app-profile version 2 configuration, never from
  producer-authored relay snapshots.
- Authenticate every extension WebSocket, bind it to the configured app and controller
  session, and reject session or app mismatches.
- Do not accept arbitrary controller prompts over the WebSocket. Commands are versioned,
  typed lifecycle operations mapped to fixed controller-turn templates.
- Treat prompts, current definitions, and generated proposals as data when building authoring
  requests.
- Use `eventId` for deduplication and expected revisions for compare-and-set updates.
- Preserve schedule, enabled state, model, tools, workspace, destinations, source-call budget,
  and unrelated prompt behavior unless the reviewed proposal explicitly changes them.
- Do not expose host tokens or producer credentials to consumers, fragments, or relay frames.
- Keep MRP domain-neutral: the relay and adapter do not call ADO, Teams, or another producer
  data source.

## Validation Requirements

- One adapter runtime registers and routes multiple app-scoped producer bindings.
- Local embedded and separated outbound-WebSocket deployments obey identical contracts.
- One generic installed extension can serve multiple apps through separate controller
  sessions, process instances, credentials, and WebSockets.
- Restart and reconnect preserve app and producer binding identity without persisting ports,
  process IDs, plaintext tokens, or run IDs.
- Undeclared, unbound, stale, malformed, duplicate, and unauthorized actions are rejected.
- `mrp.automation.run` starts only the bound saved automation and never accepts arbitrary
  execution instructions.
- A new managed automation receives the exact configured block.
- A legacy prompt produces a reviewed one-time migration proposal.
- Later configuration changes patch only the managed block without an authoring-model call.
- Proposal application rejects changed automation revisions.
- Consumer-local sorting never mutates producer configuration.

## Controller Proof

On 2026-12-17, an isolated extension proof established that:

- SDK `joinSession()` reported the exact ID of a visible app-created agent controller session;
- extension `session.sendAndWait()` produced a user and assistant turn in that same visible
  chat;
- the agent controller session exposed the native `run_workflow` tool; and
- a real saved Work Items workflow accepted one launch and created a distinct execution
  session.

The proof used a temporary authenticated loopback HTTP bridge only to drive the extension.
That bridge was removed after the test. Production remains the authenticated WebSocket design
above; the proof did not validate embedding `CopilotClient.resumeSession()` directly inside
the adapter process.

## Deferred Scope

- App setup/repair orchestration that installs the extension, provisions credentials, and
  rotates controller sessions.
- End-to-end MRP Play acceptance through the production bridge. The proof launched the saved
  workflow through a temporary controller bridge, not through the packaged MRP interaction.
- Claude, Codex, and other host strategy implementations.
- The standalone adapter service package/entry point that will host
  `@mrp/automation-adapter`.
- Final proposal/result protocol message schemas.
- Additional managed settings beyond demonstrated ordered-data configuration.
- Domain reorder until a producer with durable ordering is selected.

## Related Records

- [Producer-authoritative interactions](../features/cross-component/2026-11-12-producer-authoritative-interactions/)
- [MCP and MRP boundary](./2026-11-12-mcp-and-mrp.md)
- [Multi-platform consumer architecture](./2026-12-15-multi-platform-consumer-architecture.md)
- [Local automation MCP flow](../features/cross-component/2026-11-12-local-automation-mcp-flow/)
- [Road map](../planning/2026-11-12-road-map.md)
