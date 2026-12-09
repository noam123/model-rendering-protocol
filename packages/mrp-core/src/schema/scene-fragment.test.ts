import assert from "node:assert/strict";
import test from "node:test";
import { KpiSummaryElementSchema, MetricGroupElementSchema, SceneElementSchema } from "../types/primitive-types.js";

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
