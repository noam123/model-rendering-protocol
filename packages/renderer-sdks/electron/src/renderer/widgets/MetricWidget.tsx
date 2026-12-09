import type { MetricElement } from "@mrp/core";

export function MetricWidget({ element }: { element: MetricElement }) {
  return (
    <section>
      <header>{element.label}</header>
      <strong>
        {element.value}
        {element.unit ? ` ${element.unit}` : ""}
      </strong>
    </section>
  );
}
