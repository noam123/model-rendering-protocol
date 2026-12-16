import type { KpiSummaryElement } from "@mrp/core";

export function KpiSummaryWidget({ element }: { element: KpiSummaryElement }) {
  const primary = element.children.find((child) => child.slot === "primary");
  const subtitle = element.children.find((child) => child.slot === "subtitle");
  const description = element.children.find((child) => child.slot === "description");
  const alert = element.children.find((child) => child.slot === "alert");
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
              <dd className={subtitle.element.style ? `mrp-text--${subtitle.element.style}` : undefined}>
                {subtitle.element.content}
              </dd>
            </div>
          ) : null}
          {description?.slot === "description" ? (
            <div className="mrp-kpi-summary__fact">
              <dd className={description.element.style ? `mrp-text--${description.element.style}` : undefined}>
                {description.element.content}
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {alert?.slot === "alert" ? (
        <p className={`mrp-kpi-summary__alert${alert.element.style ? ` mrp-text--${alert.element.style}` : ""}`}>
          {alert.element.content}
        </p>
      ) : null}
    </section>
  );
}
