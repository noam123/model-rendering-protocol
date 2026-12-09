import type { MetricGroupElement } from "@mrp/core";
import { MetricWidget } from "./MetricWidget.js";

export function MetricGroupWidget({ element }: { element: MetricGroupElement }) {
  return (
    <section className="mrp-metric-group" aria-labelledby={`${element.id}-label`}>
      <h2 className="mrp-metric-group__label" id={`${element.id}-label`}>
        {element.label}
      </h2>
      <ul className="mrp-metric-group__items">
        {element.metrics.map((metric) => (
          <li className="mrp-metric-group__item" key={metric.id}>
            <MetricWidget element={metric} />
          </li>
        ))}
      </ul>
    </section>
  );
}
