import type { KpiSummaryElement } from "@mrp/core";

export function KpiSummaryWidget({ element }: { element: KpiSummaryElement }) {
  const primary = element.children.find((child) => child.slot === "primary");
  const subtitle = element.children.find((child) => child.slot === "subtitle");
  const description = element.children.find((child) => child.slot === "description");
  if (!primary || primary.slot !== "primary") {
    return null;
  }
  return (
    <section className="mrp-kpi-summary" aria-label={primary.element.label}>
      <strong className="mrp-kpi-summary__value">
        {primary.element.value}
        {primary.element.unit ? <span className="mrp-kpi-summary__unit"> {primary.element.unit}</span> : null}
      </strong>
      <p className="mrp-kpi-summary__label">{primary.element.label}</p>
      {subtitle || description ? (
        <dl className="mrp-kpi-summary__facts">
          {subtitle?.slot === "subtitle" ? (
            <div className="mrp-kpi-summary__fact">
              <dd>{subtitle.element.content}</dd>
            </div>
          ) : null}
          {description?.slot === "description" ? (
            <div className="mrp-kpi-summary__fact">
              <dd>{description.element.content}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
    </section>
  );
}
