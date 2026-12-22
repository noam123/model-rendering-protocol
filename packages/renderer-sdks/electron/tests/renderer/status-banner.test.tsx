import assert from "node:assert/strict";
import test from "node:test";
import type { SceneFragmentDescriptor, SceneStatus } from "@mrp/core";
import { renderToStaticMarkup } from "react-dom/server";
import { MrpRenderer } from "../../src/renderer/mrp-renderer.js";
import {
  collectWarningBannerKeys,
  retainActiveWarningDismissals,
  warningBannerKey,
} from "../../src/renderer/status-banner-utils.js";
import type { MrpConsumerSceneState } from "../../src/types/mrp-consumer-types.js";

const warning: SceneStatus = {
  state: "degraded",
  message: "Some observations are unavailable.",
  code: "source_failure",
};
const fragment: SceneFragmentDescriptor = {
  fragmentId: "report",
  producerId: "producer",
  label: "Research report",
  version: 1,
  lastPublishedAt: "2026-12-21T08:00:00Z",
  elementIds: ["report.summary", "report.detail"],
  status: warning,
};
const scene: MrpConsumerSceneState = {
  sceneId: "overview",
  label: "Overview",
  sequence: 1,
  updatedAt: null,
  fragments: [fragment],
  elements: fragment.elementIds.map((id) => ({ id, type: "text", content: "Retained report data.", status: warning })),
};

test("groups copied fragment warnings but isolates apps, scenes, fragments and element-owned warnings", () => {
  const key = warningBannerKey("app", "overview", warning, "report.summary", fragment);
  assert.ok(key);
  assert.equal(
    warningBannerKey("app", "overview", { code: "source_failure", ...warning }, "report.detail", fragment),
    key,
  );
  for (const otherKey of [
    warningBannerKey("other-app", "overview", warning, "report.summary", fragment),
    warningBannerKey("app", "other-scene", warning, "report.summary", fragment),
    warningBannerKey("app", "overview", warning, "report.summary", { ...fragment, fragmentId: "other-fragment" }),
    warningBannerKey("app", "overview", warning, "report.summary"),
    warningBannerKey("app", "overview", warning),
  ]) {
    assert.notEqual(otherKey, key);
  }
  const ownWarning = { ...warning, message: "An independent widget warning." };
  assert.notEqual(
    warningBannerKey("app", "overview", ownWarning, "report.summary", fragment),
    warningBannerKey("app", "overview", ownWarning, "report.detail", fragment),
  );
});

test("new content, diagnostic fields, observation time or fragment revision restore a warning", () => {
  const key = warningBannerKey("app", "overview", warning, "report.summary", fragment);
  const changes: Partial<SceneStatus>[] = [
    { message: "A changed warning." },
    { detail: "Additional context." },
    { code: "rate_limited" },
    { lastSuccessfulAt: "2026-12-20T08:00:00Z" },
    { observedAt: "2026-12-21T09:00:00Z" },
    { retryable: true },
  ];
  for (const change of changes) {
    const changedStatus = { ...warning, ...change };
    assert.notEqual(
      warningBannerKey("app", "overview", changedStatus, "report.summary", { ...fragment, status: changedStatus }),
      key,
    );
  }
  assert.notEqual(warningBannerKey("app", "overview", warning, "report.summary", { ...fragment, version: 2 }), key);
  for (const state of ["ready", "loading", "error"] as const) {
    assert.equal(warningBannerKey("app", "overview", { ...warning, state }), null);
  }
});

test("retains dismissals across tab switches but clears recovered or removed warnings before recurrence", () => {
  const active = collectWarningBannerKeys("app", [scene, { ...scene, sceneId: "details" }]);
  assert.equal(active.size, 2);
  const key = warningBannerKey("app", "overview", warning, "report.summary", fragment)!;
  const dismissed = new Set([key]);
  assert.equal(retainActiveWarningDismissals(dismissed, active), dismissed);
  const recovered = {
    ...scene,
    elements: scene.elements.map((element) => ({ ...element, status: { state: "ready" as const } })),
  };
  const retained = retainActiveWarningDismissals(dismissed, collectWarningBannerKeys("app", [recovered]));
  assert.equal(retained.size, 0);
  assert.equal(retainActiveWarningDismissals(dismissed, new Set()).size, 0);
  assert.equal(retained.has([...collectWarningBannerKeys("app", [scene])][0]!), false);
});

test("renders warning close controls without dismissing errors, loading states or ordinary text", () => {
  const markup = renderToStaticMarkup(
    <MrpRenderer
      appId="app"
      primarySceneId="overview"
      sceneIds={["overview"]}
      scenes={[
        {
          ...scene,
          status: { state: "error", message: "Active connection failure." },
          elements: [
            ...scene.elements,
            {
              id: "error",
              type: "text",
              content: "Last-known data.",
              status: {
                state: "error",
                message: "Refresh failed.",
                detail: "Retry later.",
                lastSuccessfulAt: "2026-12-20T08:00:00Z",
              },
            },
            { id: "loading", type: "text", content: "Loading data.", status: { state: "loading" } },
            { id: "warning-text", type: "text", style: "warning", content: "Ordinary report caveat." },
          ],
        },
      ]}
    />,
  );
  assert.equal((markup.match(/class="mrp-status-dismiss"/g) ?? []).length, 2);
  assert.equal((markup.match(/aria-label="Dismiss Research report warning"/g) ?? []).length, 2);
  assert.match(markup, /role="alert"/);
  assert.match(markup, /Active connection failure/);
  assert.match(markup, /Refresh failed/);
  assert.match(markup, /Stale data - last successful update/);
  assert.match(markup, /Retry later/);
  assert.match(markup, /Code: <code>source_failure<\/code>/);
  assert.match(markup, /This widget is updating/);
  assert.match(markup, /Ordinary report caveat/);
});
