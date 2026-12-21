import assert from "node:assert/strict";
import test from "node:test";
import { UpsertSceneFragmentInputSchema } from "../../src/types/scene-fragment-types.js";
import {
  KpiSummaryElementSchema,
  MetricGroupElementSchema,
  SceneElementSchema,
} from "../../src/types/primitive-types.js";

test("accepts an ordered group of equal-weight metrics", () => {
  const element = {
    id: "flight-control.environments",
    type: "metric-group",
    label: "Environment status",
    metrics: [
      {
        id: "flight-control.environments.production",
        type: "metric",
        label: "Production",
        value: 92,
        unit: "%",
      },
      {
        id: "flight-control.environments.staging",
        type: "metric",
        label: "Staging",
        value: 81,
        unit: "%",
      },
    ],
  };

  assert.deepEqual(MetricGroupElementSchema.parse(element), element);
  assert.deepEqual(SceneElementSchema.parse(element), element);
});

test("rejects empty metric groups", () => {
  const result = MetricGroupElementSchema.safeParse({
    id: "flight-control.environments",
    type: "metric-group",
    label: "Environment status",
    metrics: [],
  });

  assert.equal(result.success, false);
});

test("rejects top-level operational fields on nested group metrics", () => {
  const result = MetricGroupElementSchema.safeParse({
    id: "flight-control.environments",
    type: "metric-group",
    label: "Environment status",
    metrics: [
      {
        id: "flight-control.environments.production",
        type: "metric",
        label: "Production",
        value: 92,
        status: { state: "ready" },
      },
    ],
  });

  assert.equal(result.success, false);
});
test("accepts a KPI summary with order-independent slots", () => {
  const element = {
    id: "work-items.summary",
    type: "kpi-summary",
    children: [
      {
        slot: "description",
        element: {
          id: "work-items.sprint",
          type: "text",
          content: "Sprint: 4/8 - 18/8",
        },
      },
      {
        slot: "primary",
        element: {
          id: "work-items.active",
          type: "metric",
          label: "Active",
          value: 3,
        },
      },
      {
        slot: "subtitle",
        element: {
          id: "work-items.new",
          type: "text",
          content: "2 new work items",
        },
      },
    ],
  };

  assert.deepEqual(KpiSummaryElementSchema.parse(element), element);
  assert.deepEqual(SceneElementSchema.parse(element), element);
});

test("rejects KPI summaries without a primary slot", () => {
  const result = KpiSummaryElementSchema.safeParse({
    id: "work-items.summary",
    type: "kpi-summary",
    children: [
      {
        slot: "subtitle",
        element: {
          id: "work-items.new",
          type: "text",
          content: "2 new work items",
        },
      },
    ],
  });

  assert.equal(result.success, false);
});

test("rejects duplicate KPI slots", () => {
  const result = KpiSummaryElementSchema.safeParse({
    id: "work-items.summary",
    type: "kpi-summary",
    children: [
      {
        slot: "primary",
        element: {
          id: "work-items.active",
          type: "metric",
          label: "Active",
          value: 3,
        },
      },
      {
        slot: "subtitle",
        element: {
          id: "work-items.new",
          type: "text",
          content: "2 new work items",
        },
      },
      {
        slot: "subtitle",
        element: {
          id: "work-items.more",
          type: "text",
          content: "1 blocked",
        },
      },
    ],
  });

  assert.equal(result.success, false);
});

test("rejects flat v0.1 KPI summary fields", () => {
  const result = KpiSummaryElementSchema.safeParse({
    id: "work-items.summary",
    type: "kpi-summary",
    label: "Active",
    value: 3,
    supportingFacts: [],
  });

  assert.equal(result.success, false);
});

test("preserves an optional semantic KPI alert and rejects duplicate alert slots", () => {
  const primary = {
    slot: "primary",
    element: { id: "service.count", type: "metric", label: "Services", value: 4 },
  };
  const alert = {
    slot: "alert",
    element: { id: "service.alert", type: "text", content: "One service needs attention", style: "error" },
  };
  const element = { id: "service.summary", type: "kpi-summary", children: [alert, primary] };
  assert.deepEqual(SceneElementSchema.parse(element), element);
  assert.equal(KpiSummaryElementSchema.safeParse({ ...element, children: [primary, alert, alert] }).success, false);
  assert.equal(
    KpiSummaryElementSchema.safeParse({ ...element, children: [primary, { ...alert, element: primary.element }] })
      .success,
    false,
  );
});

test("preserves semantic table-row error emphasis and rejects arbitrary styling", () => {
  const element = {
    id: "service.table",
    type: "table",
    columns: [{ id: "service", label: "Service", type: "string" }],
    rows: [
      { id: "one", service: "One", style: "error" },
      { id: "two", service: "Two" },
    ],
  };
  assert.deepEqual(SceneElementSchema.parse(element), element);
  for (const style of ["red", "warning", { color: "red" }]) {
    assert.equal(
      SceneElementSchema.safeParse({ ...element, rows: [{ id: "one", service: "One", style }] }).success,
      false,
    );
  }
});

test("preserves fragment-level automation interactions", () => {
  const input = {
    scene: {
      appId: "dev-cockpit",
      sceneId: "scene.automations",
      label: "Automations",
      layout: { type: "stack" },
    },
    fragment: {
      fragmentId: "work-items",
      producerId: "workflow.work-items",
      label: "Work items",
      interactions: [{ type: "invoke", action: "mrp.automation.run" }],
      elements: [{ id: "work-items.summary", type: "text", content: "Three active items" }],
    },
  };

  assert.deepEqual(UpsertSceneFragmentInputSchema.parse(input), input);
});
