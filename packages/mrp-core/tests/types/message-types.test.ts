import assert from "node:assert/strict";
import test from "node:test";
import {
  AutomationRunStatusMessageSchema,
  EventResultMessageSchema,
  InteractionEventMessageSchema,
} from "../../src/types/message-types.js";

const fragmentEvent = {
  messageType: "interaction_event",
  eventId: "event-1",
  appId: "dev-cockpit",
  sceneId: "scene.automations",
  fragmentId: "work-items",
  action: "mrp.automation.run",
  baseSequence: 42,
  payload: { reason: "manual" },
  timestamp: "2026-12-16T12:00:00.000Z",
} as const;

test("accepts a fragment-scoped automation interaction", () => {
  assert.deepEqual(InteractionEventMessageSchema.parse(fragmentEvent), fragmentEvent);
});

test("requires exactly one interaction target", () => {
  assert.equal(InteractionEventMessageSchema.safeParse({ ...fragmentEvent, fragmentId: undefined }).success, false);
  assert.equal(
    InteractionEventMessageSchema.safeParse({ ...fragmentEvent, elementId: "work-items.table" }).success,
    false,
  );
});

test("validates interaction results", () => {
  const result = {
    messageType: "event_result",
    eventId: fragmentEvent.eventId,
    status: "accepted",
    detail: "Automation run accepted.",
    automationRun: {
      producerId: "workflow.work-items",
      runId: "run-1",
      executionSessionId: "execution-session-1",
      targetVersion: 21,
    },
  } as const;
  assert.deepEqual(EventResultMessageSchema.parse(result), result);
  for (const reasonCode of ["automation_binding_unavailable", "automation_configuration_unavailable"] as const) {
    assert.equal(
      EventResultMessageSchema.parse({
        messageType: "event_result",
        eventId: fragmentEvent.eventId,
        status: "rejected",
        reasonCode,
        detail: "Automation configuration is unavailable.",
      }).reasonCode,
      reasonCode,
    );
  }
});

test("validates automation execution status without conflating publication", () => {
  const status = {
    messageType: "automation_run_status",
    eventId: fragmentEvent.eventId,
    appId: fragmentEvent.appId,
    sceneId: fragmentEvent.sceneId,
    producerId: "workflow.work-items",
    fragmentId: fragmentEvent.fragmentId,
    targetVersion: 21,
    runId: "run-1",
    executionSessionId: "execution-session-1",
    executionStatus: "completed",
    observedAt: "2026-12-21T12:00:00.000Z",
  } as const;
  assert.deepEqual(AutomationRunStatusMessageSchema.parse(status), status);
});
