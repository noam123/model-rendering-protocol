---
name: connect-automation-to-mrp
description: Safely connect an existing automation to an MRP app and composite scene as an additive output while preserving its prompt, schedule, behavior, source-call budget, and existing destinations.
---

# Connect Automation to MRP

Use this skill when asked to connect, publish, mirror, or add an existing automation
to an MRP app or scene without replacing its current output.

The widget and alert-policy confirmation also applies when bootstrapping another kind of
producer. Store its confirmed mapping in producer-owned code or configuration; do not create
an automation or require the producer to invoke this skill at runtime. Confirm the complete
design before changing that mapping or publishing a preview.

This skill is the portable integration contract. When the agent is operating in the MRP
repository, `docs/setup/2026-11-12-automation-integration-guide.md` provides additional architecture
and MCP service setup context. Do not require that repository document when this skill is
installed globally and used from another workspace.

## Who Uses This Skill

The Copilot setup or automation-authoring agent uses this skill when a user asks it to
connect an existing automation to MRP. The skill guides the one-time configuration change;
it is not called by the automation, MCP service, relay, or Electron consumer.

Typical flow:

1. The user asks Copilot to connect or add an automation to an MRP scene.
2. Copilot loads this skill, presents configured MRP apps, and lets the user select one
   or create a new app profile when profile management is available.
3. When the user requests lifecycle interactions and trusted host-management capabilities are
   available, the authoring agent provisions or reuses the app's host connection and
   app-scoped automation binding.
4. Copilot resolves the selected app's capabilities, clarifies the integration's presentation
   design, and confirms every target and field mapping before following the preservation
   and verification workflow below.
5. Copilot appends the MRP publication instructions to the automation's prompt.
6. On later automation runs, the automation discovers and calls
   `mrp_upsert_scene_fragment` through the configured MCP service.

The skill has no role in normal runtime publication after setup.

## Non-Negotiable Boundary

MRP does not collect domain data. Never call ECS, ADO, Teams, databases, application
APIs, or other upstream sources on behalf of MRP. Use only results the automation
already collected for its primary behavior. MRP work is limited to serialization,
validation, composition, delivery, and rendering.

This skill is an authoring-time integration guide, not the runtime connector. Do not
instruct an automation to invoke this skill during execution. The automation should
call the registered `mrp_upsert_scene_fragment` tool directly; if that tool is absent,
report the MRP MCP service as unavailable without attempting to install or create one.

## Target Application Selection

Application selection is the first setup decision when a trusted MRP app-profile
capability is available:

1. Call the local `mrp_list_apps` tool. Do not scan or mutate `~/.mrp/apps` directly.
   Report invalid profile entries separately rather than presenting them as selectable apps.
2. Present the profiles by display name, app ID, consumer target, and subscribed scene,
   followed by a **Create new app** option.
3. If the user selects an existing app:
   - call `mrp_get_app` using the returned app ID;
   - resolve its scene subscription and consumer capabilities;
   - if it subscribes to multiple scenes, resolve the integration's target scenes through
     Required Design Clarification below;
   - reuse the selected scene's authoritative shell; and
   - do not repeat bootstrap questions about existing app settings (name, native window,
     consumer, or connection). An existing profile does not resolve this integration's
     presentation design; follow Required Design Clarification below.
4. If the user chooses **Create new app**, ask one minimal setup question at a time:
   - app display name and purpose;
   - installed consumer target, such as MRP Desktop;
   - initial native window size: small, medium, or large/full screen;
   - do not ask for grid columns, card coordinates, or card sizes; use the responsive default
     scene and let the user customize cards visually after publication;
   - theme or appearance only when requested or when no safe default exists; and
   - relay connection and primary scene only when they cannot be safely derived.
5. Call local `mrp_create_app`, then use its returned app ID, primary scene ID, and
   consumer target for the automation integration. Use `credentialRef` only for an opaque
   operating-system credential-store URI; never pass a plaintext secret.

The skill orchestrates this flow, but the local `mrp-app-manager-mcp-service` process and its
app manager own validation, filesystem isolation, persistence, and credential references.
Never write an ad hoc app directory from the automation prompt or serialize secrets into
profile data.

The dedicated app-manager MCP service exposes these tools only through local stdio. The
separate MRP publication service exposes `mrp_upsert_scene_fragment` through local stdio or
remote Streamable HTTP and never manages the user's local `~/.mrp/apps`. If the authoring
host cannot discover `mrp_list_apps`, `mrp_get_app`, and `mrp_create_app`, ask for or reuse
an explicit app ID and target scene ID, report that app-profile selection is unavailable,
and continue with that explicit app-scoped target. Scene-only publication is invalid. Do not
pretend that a profile was created.

## Automation Host Provisioning

Lifecycle actions such as `mrp.automation.run` require trusted app-scoped controller
configuration in addition to publication setup. When the app-manager/controller capability
advertises schema-version-2 support, including `mrp_upsert_automation_host` and
`mrp_upsert_automation_binding`:

1. Read the selected app and identify the automation host and configured `hostId`.
2. Reuse a healthy compatible host connection, or provision a new host-specific connection.
3. For GitHub Copilot App only, install or verify the request-driven Copilot controller
   extension through the host's supported extension-management surface.
4. For GitHub Copilot App only, create or repair one visible controller session for that
   configured host connection, activate its narrow attach/health tool, verify the reported
   session ID, and verify the authenticated adapter WebSocket health check.
5. For Claude, Codex, or another host, use that host's supported lifecycle API or bridge.
   Never assume it supports or requires the Copilot extension/session topology.
6. Persist the validated connection with `mrp_upsert_automation_host`.
7. Add or update a binding with `mrp_upsert_automation_binding`, keyed by
   `(appId, producerId)` and containing `hostId`, the saved automation ID, and explicit
   allowed actions.
8. Persist only opaque credential references. Never persist ports, process IDs, connection
   state, run IDs, or plaintext tokens.

The Copilot extension code is installed once per local Copilot profile, but its process,
controller session, WebSocket, and credential are isolated per configured Copilot host
connection. Connecting another Copilot automation may reuse that connection; connecting an
automation from another host provisions or selects that host's strategy. One MRP app may
therefore contain bindings for multiple automation hosts.

If trusted controller-management capabilities are absent, do not scan or mutate Copilot
extension directories or `app.json` directly. Report lifecycle control as unavailable and
continue with publication-only integration when that still satisfies the user's request.
Never infer lifecycle authority from relay `snapshot.json`; it is producer-authored rendered
state, not trusted setup configuration.

## Required Design Clarification

App bootstrap establishes app settings such as name, native window, consumer, and connection.
Per-integration design establishes what the user should see and why, including in an existing
app. Do not inherit dashboard hierarchy from the primary report's formatting: a table-first
report does not imply a table-first Cockpit.

Before selecting widgets, resolve the following using existing explicit answers first.
Ask one focused question at a time only for decisions that remain unanswered:

1. **At-a-glance purpose:** what should the user learn or decide from this integration?
2. **Information hierarchy:** should it show a compact summary, detailed results, or an
   overview plus a dedicated detail scene? Offer these as choices when applicable; multiple
   targets are not mandatory.
3. **Highlight semantics:** if a value or candidate is emphasized, confirm the exact measure,
   time window, ranking direction, and candidate set. Do not silently substitute monthly for
   weekly change, or rank beyond the existing report candidates.
4. **Alert policy:** ask whether alerts are wanted, including an explicit **None** choice.
   If wanted, confirm the source fields, trigger conditions, thresholds/boundaries and units,
   aggregation, observation timing/timezone, message, placement, supported semantic severity,
   and clearing/recovery condition. Confirm how missing, malformed, stale, or unavailable data
   differs from a verified normal result. Include normal, triggered, recovered, and unavailable
   examples in design confirmation, including relevant time or threshold boundaries. If multiple
   rules can match the same target, confirm their precedence or combined message. For a native
   composition, confirm which elements or rows represent each requested alert; do not assume
   every element needs one. Producers own these rules; MRP only validates and renders their
   semantic result. Choosing None does not disable operational failure reporting.
5. **Feasibility:** confirm that the design can use only already-collected data and advertised
   consumer capabilities. Do not invent historical series, probabilities, or unsupported
   visualizations. Explain missing data and resolve a feasible alternative without adding
   source calls.

Existing explicit choices count; do not ask repetitive, cosmetic, or grid-coordinate questions.
A generic approval to connect, inferred defaults, or an existing profile does not settle
missing presentation decisions.

When the user chooses None, record that decision and skip the remaining business-alert
questions. Store the confirmed alert policy in the producer's prompt, code, or configuration,
not in the protocol, relay, consumer, or reusable descriptor. Include meaningful text rather
than relying on color alone. On each publication, clear resolved emphasis according to the
confirmed policy; never treat unknown data as a verified zero or healthy result. Do not add
source calls, schedules, history, notifications, or source-system actions without separate
approval. Keep business alerts distinct from operational failure reporting and last-known data.

**Hard confirmation gate:** before changing publication instructions in the automation prompt,
changing scene subscriptions, or publishing any preview (including setup-only placeholders),
present the complete proposed design and obtain confirmation. Include the overview/detail
roles that apply, each `(appId, sceneId)` target and its authoritative label/layout/style,
the element plan, the exact role-to-existing-field mapping, highlight and alert semantics,
data limitations, and the current-view-only or future-run managed-behavior choice when
applicable. Resolve missing decisions before confirmation; do not treat a partial answer as
approval of the complete design. For multiple targets, preserve each existing authoritative
shell and confirm each target separately as part of the complete plan.
Confirmation of a design does not authorize a real automation run or unrelated mutations.

Follow [Widget Descriptor Selection](#widget-descriptor-selection) to turn the resolved design
into supported elements. Behavioral regression scenarios for this authoring contract are in
[Design clarification scenarios](./2026-12-13-design-clarification-scenarios.md).

## Managed Future-Run Behavior

When the automation emits meaningfully ordered data and the sortable fields can be enumerated,
ask this exact user-facing question during setup:

> **Should changes made in the MRP app update this automation's saved behavior for future
> runs?**

Explain:

> For example, changing "Sort by Priority" to "Sort by Target Date" would propose an update
> to the automation's saved prompt. You will review and approve the exact change before it
> is applied.

Offer:

- **Yes—allow reviewed app changes to update future automation runs**
- **No—keep app changes local to the current view**

Do not ask this question when output has no meaningful ordering, allowed fields cannot be
enumerated, or persistent control would not change future producer behavior.

If the user selects **No**, keep sorting and similar presentation choices consumer-local. Do
not add a producer configuration action or managed prompt block.

If the user selects **Yes**:

1. confirm the allowed sort fields, initial sort field, and direction;
2. show the exact proposed managed block as part of the complete prompt-change review;
3. add the block during the same preservation-safe prompt update; and
4. verify the parsed block and unchanged prompt prefix after saving.

Use this exact versioned representation:

```text
Follow the MRP-managed configuration for sorting. This block is authoritative for the
settings it contains.

[MRP_MANAGED_CONFIG_V1]
{
  "schemaVersion": 1,
  "producerId": "<producerId>",
  "sort": {
    "field": "<initialField>",
    "direction": "<ascending-or-descending>",
    "allowedFields": ["<field-1>", "<field-2>"]
  }
}
[/MRP_MANAGED_CONFIG_V1]
```

The JSON must contain only validated enumerated values. Do not put arbitrary prompt text,
tool instructions, destinations, credentials, or domain commands in the block. The block is
the deterministic patch target for future typed producer actions; it does not itself make
the current consumer interactive.

For an already connected automation without the block, do not silently rewrite its prompt in
response to a UI event. The automation-adapter flow must generate a complete migration
proposal and exact diff, obtain explicit approval, and apply that reviewed proposal against
the expected automation revision. Applying approval must not invoke the authoring model again.

`mrp.automation.run` and persistent configuration controls may be advertised in a fragment
only when the selected consumer, relay, and automation adapter implement and negotiate those
capabilities. Until then, the managed block may record the approved future-run setting, but
the UI must not show a Play or persistent-setting control or claim that an app change updated
the automation.

## Widget Descriptor Selection

Interpret rendering requests through the widget descriptors under `references/widgets/`.
Descriptors are authoring references, not runtime tools or additional protocol schemas.
They have two forms:

- **grounded element descriptors** map a stable information pattern to one semantic primitive,
  such as KPI Summary, Metric Group, or Line Chart; and
- **composition descriptors** map a confirmed pattern to multiple validated native elements.

1. Resolve the per-integration decisions in Required Design Clarification and inspect the
   automation's already-collected result before selecting a descriptor. Widget selection
   implements the confirmed information hierarchy; it does not choose one implicitly.
2. Shortlist descriptors whose required semantic roles can be populated without adding source
   calls and whose primitive is supported by the selected consumer.
3. Prefer a grounded descriptor. Select it directly only when one option clearly matches the requested information
   hierarchy. If two or more options are plausible, present at most three choices and explain
   their user-visible semantic difference without exposing implementation names or schema fields.
4. When no grounded descriptor fits, use the
   [Native Composition](./references/widgets/native-composition.md) descriptor to combine only
   supported native elements. Never emit or invent a generic `custom` element.
5. Load the full reference only for shortlisted descriptors. Do not load every descriptor into
   the working context.
6. Show the complete target design, proposed element plan, and role-to-field mapping and
   satisfy the Required Design Clarification confirmation gate before changing publication
   instructions, scene subscriptions, or publishing a preview.
7. Append the confirmed primitive or composition and exact field mapping to the automation prompt. Later runs
   must serialize that mapping deterministically and must not reinterpret the rendering intent.

Users may name a descriptor, such as **KPI Summary**, but special keywords are not required.
Natural-language requests such as "show one large active count with sprint details underneath"
are sufficient. Use [KPI Summary](./references/widgets/kpi-summary.md) when one value is
semantically dominant and the remaining values are subordinate context. Use
[Metric Group](./references/widgets/metric-group.md) when several numeric values are peers.
Use [Line Chart](./references/widgets/line-chart.md) for trends from already-collected dated
numeric observations, with confirmed units, observation basis, window, coverage, and optional
minimum/maximum markers. For a table with an always-visible history below each entity, use
[table with per-row history](./references/widgets/native-composition.md#table-with-per-row-history).
Verify the consumer's `supportedPrimitives`, exact `supportedCharts` shape, and
`supportedTableRowDetails` for nested charts or text; confirm an explicit unavailable-data
fallback instead of fabricating observations or adding MRP source calls.
Descriptors never ask the model to calculate pixel geometry, rows, columns, spans, responsive
breakpoints, or chart ticks; the consumer owns those decisions.

## Required Workflow

1. Select or create the target app profile and resolve its target scene using the rules
   above, or use an explicit `(appId, sceneId)` fallback when profile management is unavailable.
2. When lifecycle interactions are requested, apply
   [Automation Controller Provisioning](#automation-controller-provisioning) before advertising
   or binding those actions.
3. Verify that a fresh representative session in the target automation runtime discovers
   `mrp_upsert_scene_fragment`. Do not treat an enabled settings entry as proof that the
   configured MCP child process launches or advertises tools. If discovery fails, report a
   host-registration blocker; never compensate by instructing runtime execution to load this
   skill.
4. Retrieve the complete automation definition.
5. Save the original prompt verbatim and calculate a SHA-256 hash.
6. Identify and record the executable primary behavior separately from runtime guardrails,
   approval policy, and any existing MRP block. A guardrail-only prompt is not a valid primary
   task. When a pre-integration snapshot or revision is available, compare it before editing.
   If the current prompt no longer contains the source collection, processing, and primary
   output instructions the automation is expected to execute, stop and repair or obtain
   confirmation instead of treating the remaining prefix as authoritative.
7. Record the schedule, enabled state, model, execution mode, workspace type, and any
   other workflow configuration.
8. Describe the existing primary behavior before making changes, citing the exact prompt
   excerpt that instructs it.
9. Match the requested information hierarchy and already-collected data to the relevant widget
   descriptors. Resolve per-integration design and satisfy the Required Design Clarification
   confirmation gate before publication-prompt edits, scene-subscription changes, or preview
   publication. Then map the result into supported elements for each confirmed target;
   - fragment `dataAsOf` from the existing collection timestamp; and
   - typed link values for source URLs already present in the results.
10. Select stable identifiers:

- `producerId` identifies the automation;
- `fragmentId` identifies its owned fragment;
- every element ID starts with `<fragmentId>.`.

11. Apply [Managed Future-Run Behavior](#managed-future-run-behavior) when the output is
    meaningfully ordered. Record the user's current-view-only or future-run choice. If future-run
    updates are allowed, include the exact managed block with the selected `producerId` in the
    prompt-change review.
12. Retrieve or reuse the target scene's authoritative label, layout, and style within the
    selected app. Never invent a conflicting shell for an existing app-scoped scene. One
    publication updates one fragment in one selected scene. Connecting the same automation to
    another scene requires a separate confirmed publication target.
13. Add a concise MRP publication step after the original primary task without editing that
    task. Prefer a numbered continuation of the same top-level workflow over a separate
    policy-like block. Runtime instructions must state the tool call and deterministic mapping
    directly; do not add authorization claims, expanded guardrails, setup commentary, prompt
    provenance, or references to this authoring skill.
14. The appended instructions must require:

- existing output and notifications remain primary;
- every publication carries the selected `scene.appId` and `scene.sceneId`;
- only already-collected data is rendered;
- business-alert conditions, messages, placement, clearing, and unknown-data behavior follow
  the confirmed producer-owned policy, including None when selected;
- MRP makes and causes no domain-source calls;
- runtime calls `mrp_upsert_scene_fragment` directly to publish successful data and
  never invokes this authoring skill;
- fragment-scoped status publishes sanitized failures;
- last-known data is retained on status-only failures;
- MRP delivery failure does not fail or replace the primary outcome; and
- the normal output includes a concise MRP delivery result.

15. Update only the prompt unless the user explicitly requested another workflow
    configuration change.
16. Retrieve the updated workflow and verify:
    - the original prefix hash is unchanged;
    - the recorded primary-behavior excerpt remains before the MRP publication step and still
      instructs source collection, processing, and the primary output;
    - the runtime prompt reads as one cohesive task and contains no authoring-skill or setup
      instructions;
    - all recorded workflow configuration is unchanged; and
    - fragment IDs, element IDs, scene shell, selected primitive, confirmed field mapping, and
      alert policy match the intended contract; and
    - when enabled, the managed block parses as JSON, uses the selected `producerId`, contains
      only the approved allowed fields/initial sort, and leaves the original prefix unchanged.
17. Test the fragment payload against the broker and a connected consumer when the
    target endpoint is reachable, only after the design confirmation gate is satisfied.
18. Do not trigger the real workflow without explicit approval.

## Failure Policy

Use deterministic classifications for authentication, authorization, rate limiting,
timeouts, and unavailable dependencies. Keep the user-facing cause concise and explain
automatic recovery or required action when relevant. Keep machine-readable codes as
metadata and never expose secrets, stack traces, or raw internal diagnostics.

## Completion Report

Report:

- what primary behavior was preserved;
- the selected or created app profile and target scene, or whether explicit app-and-scene
  fallback was used;
- the fragment, producer, scene, and element IDs;
- whether fresh-session MCP tool discovery was verified;
- whether prompt and configuration preservation were verified;
- the confirmed alert policy, including None, and which normal, triggered, recovered, and
  unavailable scenarios were verified rather than merely proposed;
- whether future-run behavior updates were enabled and a managed configuration block was added;
- whether lifecycle control was requested and, if so, whether controller session identity,
  extension activation, WebSocket health, and the app-scoped binding were verified;
- whether broker and consumer delivery were verified;
- whether the real automation was triggered; and
- any reachability or source-system blocker.
