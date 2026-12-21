import type { ChartElement } from "@mrp/core";
import { useEffect, useRef, useState } from "react";
import { createTemporalTicks, LineChartValidationError, prepareLineChart } from "./line-chart-utils.js";

const formatValue = (value: number) =>
  new Intl.NumberFormat(undefined, {
    maximumSignificantDigits: 6,
    notation: Math.abs(value) >= 1e6 || (value !== 0 && Math.abs(value) < 1e-4) ? "scientific" : "standard",
  }).format(value);

export function LineChartWidget({ element }: { element: ChartElement }) {
  const plotRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    const updateWidth = () => setWidth(Math.max(420, plot.clientWidth));
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(plot);
    return () => observer.disconnect();
  }, [element]);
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
  const left = 78;
  const right = width - 18;
  const top = 20;
  const bottom = 186;
  const ticks = createTemporalTicks(chart.minimumTime, chart.maximumTime, left, right);
  const height = 220 + Math.max(...ticks.map((tick) => tick.row)) * 18;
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
      <div className="mrp-line-chart__plot" ref={plotRef}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          height={height}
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
          {ticks.map((tick) => (
            <g key={tick.time} className="mrp-line-chart__tick">
              <line className="mrp-line-chart__axis" x1={tick.position} x2={tick.position} y1={bottom} y2={bottom + 5} />
              <text x={tick.labelPosition} y={210 + tick.row * 18} textAnchor={tick.textAnchor}>
                {tick.label}
              </text>
            </g>
          ))}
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
