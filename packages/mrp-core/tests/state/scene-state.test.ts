import assert from "node:assert/strict";
import test from "node:test";
import { SceneStateError } from "../../src/errors/state/scene-state-error.js";
import type { KeyFrame } from "../../src/types/message-types.js";
import { SceneState } from "../../src/state/scene-state.js";

function keyFrame(sceneId: string, sequence = 1): KeyFrame {
  return {
    messageType: "frame",
    frameType: "key",
    sequence,
    timestamp: "2026-07-22T00:00:00.000Z",
    appId: "app.test",
    sceneId,
    scene: {
      label: "Test",
      updatedAt: "2026-07-22T00:00:00.000Z",
      layout: { type: "stack" },
      elements: [],
    },
  };
}

test("rejects an initial keyframe for a different expected scene", () => {
  const state = new SceneState("scene.expected", "app.test");

  assert.throws(
    () => state.applyKeyFrame(keyFrame("scene.other")),
    (error: unknown) =>
      error instanceof SceneStateError &&
      error.message === "keyframe scene mismatch (expected scene.expected, got scene.other)",
  );
  assert.equal(state.getSceneId(), null);
  assert.equal(state.getSequence(), 0);
});

test("rejects a keyframe that attempts to switch an established scene", () => {
  const state = new SceneState();
  state.applyKeyFrame(keyFrame("scene.original", 7));

  assert.throws(() => state.applyKeyFrame(keyFrame("scene.other", 8)), SceneStateError);
  assert.equal(state.getSceneId(), "scene.original");
  assert.equal(state.getSequence(), 7);
});

test("rejects a keyframe for a different expected app", () => {
  const state = new SceneState("scene.expected", "app.expected");

  assert.throws(
    () => state.applyKeyFrame(keyFrame("scene.expected")),
    (error: unknown) =>
      error instanceof SceneStateError &&
      error.message === "keyframe app mismatch (expected app.expected, got app.test)",
  );
  assert.equal(state.getAppId(), null);
});

test("retains composite fragment descriptors in snapshots", () => {
  const state = new SceneState("scene.fragments");
  const frame = keyFrame("scene.fragments");
  frame.scene.fragments = [
    {
      fragmentId: "teams",
      producerId: "workflow.teams",
      label: "Teams",
      elementIds: ["teams.summary"],
      version: 1,
      lastPublishedAt: "2026-07-30T10:00:00.000Z",
    },
  ];

  state.applyKeyFrame(frame);

  assert.deepEqual(state.snapshot().fragments, frame.scene.fragments);
});
