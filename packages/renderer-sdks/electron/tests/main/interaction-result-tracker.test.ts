import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_INTERACTION_RESULT_TIMEOUT_MS,
  InteractionResultTracker,
} from "../../src/main/interaction-result-tracker.js";

test("allows the full controller command lifetime plus transport allowance", () => {
  assert.ok(DEFAULT_INTERACTION_RESULT_TIMEOUT_MS > 120_000);
});

test("resolves the matching interaction result exactly once", async () => {
  const tracker = new InteractionResultTracker();
  const pending = tracker.wait("event-1");

  assert.equal(
    tracker.resolve({
      messageType: "event_result",
      eventId: "event-1",
      status: "accepted",
      detail: "Automation run accepted.",
    }),
    true,
  );
  assert.deepEqual(await pending, {
    status: "accepted",
    detail: "Automation run accepted.",
  });
  assert.equal(
    tracker.resolve({
      messageType: "event_result",
      eventId: "event-1",
      status: "accepted",
    }),
    false,
  );
});

test("rejects pending interactions when the relay disconnects", async () => {
  const tracker = new InteractionResultTracker();
  const first = tracker.wait("event-1");
  const second = tracker.wait("event-2");

  tracker.rejectAll("The relay disconnected.");

  assert.deepEqual(await Promise.all([first, second]), [
    {
      status: "rejected",
      reasonCode: "producer_unavailable",
      detail: "The relay disconnected.",
    },
    {
      status: "rejected",
      reasonCode: "producer_unavailable",
      detail: "The relay disconnected.",
    },
  ]);
});

test("rejects an interaction when its result times out", async () => {
  const tracker = new InteractionResultTracker(1);

  assert.deepEqual(await tracker.wait("event-1"), {
    status: "rejected",
    reasonCode: "producer_unavailable",
    detail: "The producer did not respond to the interaction request.",
  });
});
