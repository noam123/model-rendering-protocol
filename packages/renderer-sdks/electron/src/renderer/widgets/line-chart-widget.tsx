import type { ChartElement } from "@mrp/core";
import { LineChartValidationError, prepareLineChart } from "./line-chart-utils.js";

const formatValue = (value: number) =>
  new Intl.NumberFormat(undefined, {
    maximumSignificantDigits: 6,
    notation: Math.abs(value) >= 1e6 || (value !== 0 && Math.abs(value) < 1e-4) ? "scientific" : "standard",
  }).format(value);

export function LineChartWidget({ element }: { element: ChartElement }) {
  let chart: ReturnType<typeof prepareLineChart>;
  try {
    chart = prepareLineChart(element);
  } catch (error) {
    if (!(error instanceof LineChartValidationError)) throw error;
    return (
      <p role="alert" className="mrp-chart-error">
        {error.message}
      </p>
    );
  }
  const width = 720;
  const height = 220;
  const left = 78;
  const right = width - 18;
  const top = 20;
  const bottom = height - 34;
  const valueScale = Math.max(Math.abs(chart.minimumValue), Math.abs(chart.maximumValue), 1);
  const positionX = (time: number) =>
    chart.maximumTime === chart.minimumTime
      ? (left + right) / 2
      : left + ((time - chart.minimumTime) / (chart.maximumTime - chart.minimumTime)) * (right - left);
  const positionY = (value: number) =>
    chart.maximumValue === chart.minimumValue
      ? (top + bottom) / 2
      : bottom -
        ((value / valueScale - chart.minimumValue / valueScale) /
          (chart.maximumValue / valueScale - chart.minimumValue / valueScale)) *
          (bottom - top);
  return (
    <figure className="mrp-line-chart">
      <figcaption>
        {element.axes.y.label ?? "Value"} · {element.axes.x.label ?? "Date"}
      </figcaption>
      <div className="mrp-line-chart__plot">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`${chart.series.map((series) => series.label).join(", ")} line chart`}
        >
          <title>{`${chart.series.map((series) => series.label).join(", ")}: ${element.axes.y.label ?? "Value"} over ${element.axes.x.label ?? "Date"}`}</title>
          <line className="mrp-line-chart__axis" x1={left} x2={left} y1={top} y2={bottom} />
          <line className="mrp-line-chart__axis" x1={left} x2={right} y1={bottom} y2={bottom} />
          <text x={left - 8} y={top + 4} textAnchor="end">
            {formatValue(chart.maximumValue)}
          </text>
          <text x={left - 8} y={bottom} textAnchor="end">
            {formatValue(chart.minimumValue)}
          </text>
          <text x={left} y={height - 10}>
            {new Date(chart.minimumTime).toISOString().slice(0, 10)}
          </text>
          <text x={right} y={height - 10} textAnchor="end">
            {new Date(chart.maximumTime).toISOString().slice(0, 10)}
          </text>
          {chart.series.map((series, index) => (
            <g key={series.id} className={`mrp-line-chart__series mrp-line-chart__series--${index % 4}`}>
              <polyline
                fill="none"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                points={series.points.map((point) => `${positionX(point.time)},${positionY(point.v)}`).join(" ")}
              />
              {series.points.length === 1 ? (
                <circle cx={positionX(series.minimum.time)} cy={positionY(series.minimum.v)} r="4" />
              ) : null}
              {element.highlightExtrema ? (
                <>
                  <circle
                    className="mrp-line-chart__minimum"
                    cx={positionX(series.minimum.time)}
                    cy={positionY(series.minimum.v)}
                    r="5"
                  >
                    <title>{`Low: ${series.minimum.t} · ${formatValue(series.minimum.v)}`}</title>
                  </circle>
                  <rect
                    className="mrp-line-chart__maximum"
                    x={positionX(series.maximum.time) - 5}
                    y={positionY(series.maximum.v) - 5}
                    width="10"
                    height="10"
                  >
                    <title>{`High: ${series.maximum.t} · ${formatValue(series.maximum.v)}`}</title>
                  </rect>
                </>
              ) : null}
            </g>
          ))}
        </svg>
      </div>
      <ul className="mrp-line-chart__legend">
        {chart.series.map((series, index) => (
          <li key={series.id} className={`mrp-line-chart__series mrp-line-chart__series--${index % 4}`}>
            <strong>{series.label}</strong>
            {element.highlightExtrema ? (
              <>
                <span>
                  ○ Low: {series.minimum.t} · {formatValue(series.minimum.v)}
                </span>
                <span>
                  □ High: {series.maximum.t} · {formatValue(series.maximum.v)}
                </span>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </figure>
  );
}
