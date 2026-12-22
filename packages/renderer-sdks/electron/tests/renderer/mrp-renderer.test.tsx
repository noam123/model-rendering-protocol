import assert from "node:assert/strict";
import test from "node:test";
import type { SceneElement, SceneFragmentDescriptor } from "@mrp/core";
import { renderToStaticMarkup } from "react-dom/server";
import {
  AutomationConnectionStatus,
  InteractionErrorNotice,
  MrpRenderer,
  filterHiddenFragmentElements,
  isCustomizableOverviewScene,
  resolveAutomationConfigurationRecovery,
  resolveLatestAutomationRunForProducer,
  resolveAutomationRunStatusLabel,
} from "../../src/renderer/mrp-renderer.js";

test("renders sanitized automation controller status", () => {
  assert.match(
    renderToStaticMarkup(
      <AutomationConnectionStatus
        relayStatus="connected"
        automationHosts={[{ hostId: "local-primary", displayName: "Local Controller", status: "authenticated" }]}
      />,
    ),
    />Local Controller<\/span>/,
  );
  assert.match(
    renderToStaticMarkup(
      <AutomationConnectionStatus
        relayStatus="connected"
        automationHosts={[{ hostId: "copilot-primary", displayName: "GHCP Controller", status: "disconnected" }]}
      />,
    ),
    /mrp-automation-status--disconnected.*GHCP Controller disconnected/,
  );
  assert.match(
    renderToStaticMarkup(
      <AutomationConnectionStatus
        relayStatus="connecting"
        automationHosts={[{ hostId: "copilot-primary", displayName: "GHCP Controller", status: "authenticated" }]}
      />,
    ),
    /Relay connecting/,
  );
});

const elements: SceneElement[] = [
  { id: "teams.summary", type: "text", content: "Teams" },
  { id: "teams.detail", type: "text", content: "Teams detail" },
  { id: "flights.summary", type: "text", content: "Flights" },
];

const fragments: SceneFragmentDescriptor[] = [
  {
    fragmentId: "teams",
    producerId: "workflow.teams",
    label: "Teams",
    elementIds: ["teams.summary", "teams.detail"],
    version: 1,
    lastPublishedAt: "2026-07-30T10:00:00.000Z",
  },
  {
    fragmentId: "flights",
    producerId: "workflow.flights",
    label: "Flights",
    elementIds: ["flights.summary"],
    version: 1,
    lastPublishedAt: "2026-07-30T10:00:00.000Z",
  },
];
const teamsOverviewElement = elements[0]!;
const teamsDetailElement = elements[1]!;
const teamsOverviewFragment = fragments[0]!;

test("filters every element owned by a hidden fragment", () => {
  assert.deepEqual(
    filterHiddenFragmentElements(elements, fragments, new Set(["teams"])).map((element) => element.id),
    ["flights.summary"],
  );
});

test("enables consumer-local cards only for the primary overview scene", () => {
  assert.equal(isCustomizableOverviewScene(true, "scene.overview", "scene.overview", 2), true);
  assert.equal(isCustomizableOverviewScene(true, "scene.work-items", "scene.overview", 1), false);
  assert.equal(isCustomizableOverviewScene(false, "scene.overview", "scene.overview", 2), false);
});

test("renders labeled scene tabs in app-profile order", () => {
  const markup = renderToStaticMarkup(
    <MrpRenderer
      appId="dev-cockpit"
      primarySceneId="scene.overview"
      sceneIds={["scene.overview", "scene.work-items"]}
      scenes={[
        {
          sceneId: "scene.work-items",
          label: "Work Items",
          updatedAt: "2026-11-30T08:00:00.000Z",
          sequence: 2,
          elements: [],
          layout: { type: "stack" },
        },
        {
          sceneId: "scene.overview",
          label: "Overview",
          updatedAt: "2026-11-30T08:00:00.000Z",
          sequence: 1,
          elements: [],
          layout: { type: "grid", columns: 2 },
        },
      ]}
    />,
  );

  assert.ok(markup.indexOf("Overview") < markup.indexOf("Work Items"));
  assert.match(markup, /aria-label="App scenes"/);
  assert.match(markup, /class="mrp-scene-pane"/);
});

test("shows automation activity on the corresponding scene tab", () => {
  const overviewFragment: SceneFragmentDescriptor = {
    fragmentId: "flight-control-summary",
    producerId: "workflow.flight-control",
    label: "Flight Control",
    elementIds: [],
    version: 4,
    lastPublishedAt: "2026-12-22T07:40:00.000Z",
  };
  const detailFragment = { ...overviewFragment, fragmentId: "flight-control-detail" };
  const markup = renderToStaticMarkup(
    <MrpRenderer
      appId="dev-cockpit"
      primarySceneId="scene.overview"
      sceneIds={["scene.overview", "scene.flight-control"]}
      scenes={[
        {
          sceneId: "scene.overview",
          label: "Cockpit",
          updatedAt: null,
          sequence: 1,
          elements: [],
          fragments: [overviewFragment],
          layout: { type: "stack" },
        },
        {
          sceneId: "scene.flight-control",
          label: "Flight Control",
          updatedAt: null,
          sequence: 2,
          elements: [],
          fragments: [detailFragment],
          layout: { type: "stack" },
        },
      ]}
      automationRuns={[
        {
          messageType: "automation_run_status",
          eventId: "event-flight-control",
          appId: "dev-cockpit",
          sceneId: "scene.overview",
          fragmentId: overviewFragment.fragmentId,
          producerId: "workflow.flight-control",
          targetVersion: 4,
          runId: "run-flight-control",
          executionSessionId: "execution-flight-control",
          executionStatus: "running",
          observedAt: "2026-12-22T07:45:00.000Z",
          publicationStatus: "awaiting",
        },
      ]}
    />,
  );

  assert.match(markup, /class="mrp-navigation__tab--busy"[^>]*aria-label="Flight Control, automation running"/);
  assert.match(markup, /mrp-navigation__busy-indicator/);
  assert.doesNotMatch(markup, /aria-label="Cockpit, automation running"/);
});

test("shares automation lifecycle state across fragments owned by the same producer", () => {
  const run = {
    messageType: "automation_run_status" as const,
    eventId: "event-flight-control",
    appId: "dev-cockpit",
    sceneId: "scene.overview",
    fragmentId: "flight-control-summary",
    producerId: "workflow.flight-control",
    targetVersion: 4,
    runId: "run-flight-control",
    executionSessionId: "execution-flight-control",
    executionStatus: "running" as const,
    observedAt: "2026-12-22T07:45:00.000Z",
    publicationStatus: "awaiting" as const,
  };

  assert.equal(resolveLatestAutomationRunForProducer("workflow.flight-control", [run]), run);
  assert.equal(resolveLatestAutomationRunForProducer("workflow.teams", [run]), undefined);
});

test("makes an overview widget clickable when the same producer owns one detail scene", () => {
  const detailFragment = {
    ...teamsOverviewFragment,
    fragmentId: "teams-detail",
    elementIds: ["teams.detail"],
  };
  const markup = renderToStaticMarkup(
    <MrpRenderer
      appId="dev-cockpit"
      primarySceneId="scene.overview"
      sceneIds={["scene.overview", "scene.teams"]}
      scenes={[
        {
          sceneId: "scene.overview",
          label: "Overview",
          updatedAt: "2026-12-14T08:00:00.000Z",
          sequence: 1,
          elements: [teamsOverviewElement],
          fragments: [teamsOverviewFragment],
          layout: { type: "stack" },
        },
        {
          sceneId: "scene.teams",
          label: "Teams",
          updatedAt: "2026-12-14T08:00:00.000Z",
          sequence: 1,
          elements: [teamsDetailElement],
          fragments: [detailFragment],
          layout: { type: "stack" },
        },
      ]}
    />,
  );

  assert.match(markup, /class="mrp-widget mrp-widget--standard mrp-widget--secondary mrp-widget--clickable "/);
  assert.match(markup, /tabindex="0"/);
  assert.match(markup, /aria-label="Open Teams tab"/);
  assert.doesNotMatch(markup, /mrp-fragment-refresh|>Refresh<\/button>/);
});

test("places fragment actions in a toolbar before table headers without adding chrome to unowned widgets", () => {
  const table: SceneElement = {
    id: "work-items.table",
    type: "table",
    columns: [
      { id: "priority", label: "Priority", type: "number" },
      { id: "dueDate", label: "Due date", type: "datetime" },
    ],
    rows: [{ id: "item", priority: 1, dueDate: "2026-12-20" }],
  };
  const scene = {
    sceneId: "scene.work-items",
    label: "Work Items",
    updatedAt: null,
    sequence: 1,
    elements: [table],
    layout: { type: "stack" as const },
  };
  const render = (owned: boolean) =>
    renderToStaticMarkup(
      <MrpRenderer
        appId="dev-cockpit"
        primarySceneId={scene.sceneId}
        sceneIds={[scene.sceneId]}
        scenes={[
          {
            ...scene,
            fragments: owned ? [{ ...teamsOverviewFragment, label: "Work Items", elementIds: [table.id] }] : [],
          },
        ]}
      />,
    );
  const ownedMarkup = render(true);
  assert.match(
    ownedMarkup,
    /<header class="mrp-widget-toolbar"><div class="mrp-widget-toolbar__actions">.*aria-label="Manage Work Items".*<\/header><section><table>/,
  );
  assert.ok(ownedMarkup.indexOf("</header>") < ownedMarkup.indexOf("<thead>"));
  assert.doesNotMatch(ownedMarkup, /mrp-fragment-refresh|mrp-refresh-error/);
  assert.doesNotMatch(render(false), /mrp-widget-toolbar/);
});

test("renders Play only when the fragment declares automation run", () => {
  const scene = {
    sceneId: "scene.overview",
    label: "Overview",
    updatedAt: null,
    sequence: 10,
    elements: [teamsOverviewElement],
    layout: { type: "stack" as const },
  };
  const render = (fragment: SceneFragmentDescriptor) =>
    renderToStaticMarkup(
      <MrpRenderer
        appId="dev-cockpit"
        primarySceneId={scene.sceneId}
        sceneIds={[scene.sceneId]}
        scenes={[{ ...scene, fragments: [fragment] }]}
      />,
    );

  assert.doesNotMatch(render(teamsOverviewFragment), /Run Teams automation/);
  assert.match(
    render({
      ...teamsOverviewFragment,
      interactions: [{ type: "invoke", action: "mrp.automation.run" }],
    }),
    /aria-label="Run Teams automation"/,
  );
});

test("renders execution and publication as one linear lifecycle", () => {
  const fragment = {
    ...teamsOverviewFragment,
    interactions: [{ type: "invoke" as const, action: "mrp.automation.run" }],
  };
  const markup = renderToStaticMarkup(
    <MrpRenderer
      appId="dev-cockpit"
      primarySceneId="scene.overview"
      sceneIds={["scene.overview"]}
      scenes={[
        {
          sceneId: "scene.overview",
          label: "Overview",
          updatedAt: null,
          sequence: 10,
          elements: [teamsOverviewElement],
          fragments: [fragment],
          layout: { type: "stack" },
        },
      ]}
      automationRuns={[
        {
          messageType: "automation_run_status",
          eventId: "event-1",
          appId: "dev-cockpit",
          sceneId: "scene.overview",
          producerId: fragment.producerId,
          fragmentId: fragment.fragmentId,
          targetVersion: fragment.version,
          runId: "run-1",
          executionSessionId: "execution-session-1",
          executionStatus: "completed",
          observedAt: "2026-12-21T12:00:00.000Z",
          publicationStatus: "awaiting",
        },
      ]}
    />,
  );

  assert.match(markup, />Awaiting update<\/span>/);
  assert.doesNotMatch(markup, /Execution:|Publication:/);
  assert.match(markup, /mrp-fragment-run__spinner/);
  assert.match(markup, /aria-label="Teams automation is active"[^>]*disabled=""/);
});

test("disables Play while an automation execution is running", () => {
  const fragment = {
    ...teamsOverviewFragment,
    interactions: [{ type: "invoke" as const, action: "mrp.automation.run" }],
  };
  const markup = renderToStaticMarkup(
    <MrpRenderer
      appId="dev-cockpit"
      primarySceneId="scene.overview"
      sceneIds={["scene.overview"]}
      scenes={[
        {
          sceneId: "scene.overview",
          label: "Overview",
          updatedAt: "2026-12-21T12:00:00.000Z",
          sequence: 1,
          elements: [teamsOverviewElement],
          fragments: [fragment],
          layout: { type: "stack" },
        },
      ]}
      relayConnectionStatus="connected"
      automationRuns={[
        {
          messageType: "automation_run_status",
          eventId: "event-1",
          appId: "dev-cockpit",
          sceneId: "scene.overview",
          fragmentId: fragment.fragmentId,
          producerId: fragment.producerId,
          targetVersion: 1,
          runId: "run-1",
          executionSessionId: "execution-session-1",
          executionStatus: "running",
          observedAt: "2026-12-21T12:00:00.000Z",
          publicationStatus: "awaiting",
        },
      ]}
    />,
  );

  assert.match(markup, />Running<\/span>/);
  assert.match(markup, /mrp-fragment-run__spinner/);
  assert.match(markup, /aria-label="Teams automation is active"[^>]*disabled=""/);
  assert.doesNotMatch(markup, />▶<\/span>/);
});

test("disables detail Play while the same producer runs from the overview", () => {
  const detailFragment = {
    ...teamsOverviewFragment,
    fragmentId: "teams-detail",
    interactions: [{ type: "invoke" as const, action: "mrp.automation.run" }],
  };
  const markup = renderToStaticMarkup(
    <MrpRenderer
      appId="dev-cockpit"
      primarySceneId="scene.teams"
      sceneIds={["scene.teams"]}
      scenes={[
        {
          sceneId: "scene.teams",
          label: "Teams",
          updatedAt: "2026-12-21T12:00:00.000Z",
          sequence: 2,
          elements: [teamsDetailElement],
          fragments: [detailFragment],
          layout: { type: "stack" },
        },
      ]}
      relayConnectionStatus="connected"
      automationRuns={[
        {
          messageType: "automation_run_status",
          eventId: "event-overview",
          appId: "dev-cockpit",
          sceneId: "scene.overview",
          fragmentId: teamsOverviewFragment.fragmentId,
          producerId: detailFragment.producerId,
          targetVersion: 1,
          runId: "run-overview",
          executionSessionId: "execution-overview",
          executionStatus: "running",
          observedAt: "2026-12-21T12:00:00.000Z",
          publicationStatus: "awaiting",
        },
      ]}
    />,
  );

  assert.match(markup, /aria-label="Teams automation is active"[^>]*disabled=""/);
  assert.doesNotMatch(markup, />▶<\/span>/);
});

test("disables overview Play while the same producer runs from the detail scene", () => {
  const overviewFragment = {
    ...teamsOverviewFragment,
    interactions: [{ type: "invoke" as const, action: "mrp.automation.run" }],
  };
  const markup = renderToStaticMarkup(
    <MrpRenderer
      appId="dev-cockpit"
      primarySceneId="scene.overview"
      sceneIds={["scene.overview"]}
      scenes={[
        {
          sceneId: "scene.overview",
          label: "Cockpit",
          updatedAt: "2026-12-21T12:00:00.000Z",
          sequence: 1,
          elements: [teamsOverviewElement],
          fragments: [overviewFragment],
          layout: { type: "stack" },
        },
      ]}
      relayConnectionStatus="connected"
      automationRuns={[
        {
          messageType: "automation_run_status",
          eventId: "event-detail",
          appId: "dev-cockpit",
          sceneId: "scene.teams",
          fragmentId: "teams-detail",
          producerId: overviewFragment.producerId,
          targetVersion: 1,
          runId: "run-detail",
          executionSessionId: "execution-detail",
          executionStatus: "running",
          observedAt: "2026-12-21T12:00:00.000Z",
          publicationStatus: "awaiting",
        },
      ]}
    />,
  );

  assert.match(markup, /aria-label="Teams automation is active"[^>]*disabled=""/);
  assert.doesNotMatch(markup, />▶<\/span>/);
});

test("treats publication as terminal even when execution status is unavailable", () => {
  const fragment = {
    ...teamsOverviewFragment,
    interactions: [{ type: "invoke" as const, action: "mrp.automation.run" }],
  };
  const markup = renderToStaticMarkup(
    <MrpRenderer
      appId="dev-cockpit"
      primarySceneId="scene.overview"
      sceneIds={["scene.overview"]}
      scenes={[
        {
          sceneId: "scene.overview",
          label: "Overview",
          updatedAt: "2026-12-21T12:00:00.000Z",
          sequence: 2,
          elements: [teamsOverviewElement],
          fragments: [fragment],
          layout: { type: "stack" },
        },
      ]}
      relayConnectionStatus="connected"
      automationRuns={[
        {
          messageType: "automation_run_status",
          eventId: "event-1",
          appId: "dev-cockpit",
          sceneId: "scene.overview",
          fragmentId: fragment.fragmentId,
          producerId: fragment.producerId,
          targetVersion: 1,
          runId: "run-1",
          executionSessionId: "execution-session-1",
          executionStatus: "unknown",
          observedAt: "2026-12-21T12:00:00.000Z",
          publicationStatus: "updated",
        },
      ]}
    />,
  );

  assert.match(markup, />Update received<\/span>/);
  assert.match(markup, /aria-label="Run Teams automation"/);
  assert.match(markup, />▶<\/span>/);
  assert.doesNotMatch(markup, /disabled=""/);
});

test("shows a new submission instead of the previous terminal publication status", () => {
  const completedRun = {
    messageType: "automation_run_status" as const,
    eventId: "event-1",
    appId: "dev-cockpit",
    sceneId: "scene.overview",
    fragmentId: "teams",
    producerId: "workflow.teams",
    targetVersion: 1,
    runId: "run-1",
    executionSessionId: "execution-session-1",
    executionStatus: "unknown" as const,
    observedAt: "2026-12-21T12:00:00.000Z",
    publicationStatus: "updated" as const,
  };

  assert.equal(resolveAutomationRunStatusLabel(undefined, completedRun, "ready"), "Update received");
  assert.equal(resolveAutomationRunStatusLabel("submitting", completedRun, "ready"), "Sending run request");
});

test("reports a missing publication after the bounded timeout", () => {
  const fragment = {
    ...teamsOverviewFragment,
    interactions: [{ type: "invoke" as const, action: "mrp.automation.run" }],
  };
  const markup = renderToStaticMarkup(
    <MrpRenderer
      appId="dev-cockpit"
      primarySceneId="scene.overview"
      sceneIds={["scene.overview"]}
      scenes={[
        {
          sceneId: "scene.overview",
          label: "Overview",
          updatedAt: "2026-12-21T12:00:00.000Z",
          sequence: 1,
          elements: [teamsOverviewElement],
          fragments: [fragment],
          layout: { type: "stack" },
        },
      ]}
      relayConnectionStatus="connected"
      automationRuns={[
        {
          messageType: "automation_run_status",
          eventId: "event-1",
          appId: "dev-cockpit",
          sceneId: "scene.overview",
          fragmentId: fragment.fragmentId,
          producerId: fragment.producerId,
          targetVersion: 1,
          runId: "run-1",
          executionSessionId: "execution-session-1",
          executionStatus: "timed_out",
          observedAt: "2026-12-21T12:30:00.000Z",
          publicationStatus: "not_received",
        },
      ]}
    />,
  );

  assert.match(markup, />Update not received<\/span>/);
  assert.match(markup, /aria-label="Run Teams automation"/);
  assert.doesNotMatch(markup, /mrp-fragment-run__spinner/);
});

test("shows a producer-reported error as a received terminal update", () => {
  const fragment = {
    ...teamsOverviewFragment,
    status: { state: "error" as const, message: "Publication data unavailable" },
    interactions: [{ type: "invoke" as const, action: "mrp.automation.run" }],
  };
  const markup = renderToStaticMarkup(
    <MrpRenderer
      appId="dev-cockpit"
      primarySceneId="scene.overview"
      sceneIds={["scene.overview"]}
      scenes={[
        {
          sceneId: "scene.overview",
          label: "Overview",
          updatedAt: "2026-12-21T12:00:00.000Z",
          sequence: 2,
          elements: [teamsOverviewElement],
          fragments: [fragment],
          layout: { type: "stack" },
        },
      ]}
      relayConnectionStatus="connected"
      automationRuns={[
        {
          messageType: "automation_run_status",
          eventId: "event-1",
          appId: "dev-cockpit",
          sceneId: "scene.overview",
          fragmentId: fragment.fragmentId,
          producerId: fragment.producerId,
          targetVersion: 1,
          runId: "run-1",
          executionSessionId: "execution-session-1",
          executionStatus: "running",
          observedAt: "2026-12-21T12:00:00.000Z",
          publicationStatus: "updated",
        },
      ]}
    />,
  );

  assert.match(markup, />Producer reported error<\/span>/);
  assert.match(markup, /aria-label="Run Teams automation"/);
});

test("renders a dismissible interaction error notice", () => {
  const markup = renderToStaticMarkup(
    <InteractionErrorNotice
      fragment={teamsOverviewFragment}
      message="The relay is unavailable. The interaction was not submitted."
      onDismiss={() => undefined}
    />,
  );

  assert.match(markup, /class="mrp-interaction-error"/);
  assert.match(markup, /The relay is unavailable\. The interaction was not submitted\./);
  assert.match(markup, /aria-label="Dismiss Teams interaction error"/);
  assert.match(markup, /title="Dismiss"/);
});

test("renders reload recovery only for automation configuration failures", () => {
  const recoveryAction = resolveAutomationConfigurationRecovery(
    {
      message: "No automation binding is configured for this producer.",
      reasonCode: "automation_binding_unavailable",
    },
    () => undefined,
  );
  const markup = renderToStaticMarkup(
    <InteractionErrorNotice
      fragment={teamsOverviewFragment}
      message="No automation binding is configured for this producer."
      onDismiss={() => undefined}
      recoveryAction={recoveryAction}
    />,
  );

  assert.match(markup, />Reload Automation Configuration<\/button>/);
  assert.equal(
    resolveAutomationConfigurationRecovery(
      {
        message: "The producer binding does not allow this action.",
        reasonCode: "unauthorized_action",
      },
      () => undefined,
    ),
    undefined,
  );
});
