import type { ChartElement } from "@mrp/core";

const calendarDate = /^\d{4}-\d{2}-\d{2}$/;
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export class LineChartValidationError extends Error {}

export function createTemporalTicks(minimumTime: number, maximumTime: number, left: number, right: number) {
  const times = [minimumTime];
  const quarter = new Date(minimumTime);
  quarter.setUTCHours(0, 0, 0, 0);
  quarter.setUTCMonth(Math.floor(quarter.getUTCMonth() / 3) * 3, 1);
  quarter.setUTCMonth(quarter.getUTCMonth() + 3);
  while (quarter.getTime() < maximumTime) {
    times.push(quarter.getTime());
    quarter.setUTCMonth(quarter.getUTCMonth() + 3);
  }
  if (maximumTime !== minimumTime) times.push(maximumTime);
  const rowEnds: number[] = [];
  return times.map((time, index) => {
    const position =
      minimumTime === maximumTime
        ? (left + right) / 2
        : left + ((time - minimumTime) / (maximumTime - minimumTime)) * (right - left);
    const textAnchor: "start" | "middle" | "end" =
      times.length === 1 ? "middle" : index === 0 ? "start" : index === times.length - 1 ? "end" : "middle";
    const labelWidth = 76;
    const labelPosition =
      textAnchor === "middle" ? Math.max(left + labelWidth / 2, Math.min(right - labelWidth / 2, position)) : position;
    const labelLeft = labelPosition - (textAnchor === "start" ? 0 : textAnchor === "end" ? labelWidth : labelWidth / 2);
    let row = rowEnds.findIndex((end) => end + 8 <= labelLeft);
    if (row === -1) row = rowEnds.length;
    rowEnds[row] = labelLeft + labelWidth;
    return { time, position, labelPosition, textAnchor, row, label: new Date(time).toISOString().slice(0, 10) };
  });
}

function temporalValue(value: string): number {
  if (!calendarDate.test(value) && !timestamp.test(value)) {
    throw new LineChartValidationError("Line chart dates must be ISO calendar dates or timestamps with a timezone.");
  }
  const parsed = Date.parse(value);
  if (
    !Number.isFinite(parsed) ||
    new Date(`${value.slice(0, 10)}T00:00:00Z`).toISOString().slice(0, 10) !== value.slice(0, 10)
  ) {
    throw new LineChartValidationError("Line chart contains an invalid date.");
  }
  return parsed;
}

export function prepareLineChart(element: ChartElement) {
  if (element.chartType !== "line" || element.axes.x.type !== "temporal" || element.axes.y.type !== "quantitative") {
    throw new LineChartValidationError(
      "Unsupported chart: this consumer supports line charts with temporal x and quantitative y axes.",
    );
  }
  if (element.series.length === 0) {
    throw new LineChartValidationError("Chart data unavailable: no series supplied.");
  }
  const seriesIds = new Set<string>();
  const series = element.series.map((series) => {
    if (seriesIds.has(series.id) || series.points.length === 0) {
      throw new LineChartValidationError(
        "Chart data unavailable: each series requires a unique id and at least one point.",
      );
    }
    seriesIds.add(series.id);
    const dates = new Set<number>();
    const points = series.points
      .map((point) => {
        const time = temporalValue(point.t);
        if (!Number.isFinite(point.v) || dates.has(time)) {
          throw new LineChartValidationError(
            "Line chart points must have finite values and unique dates within each series.",
          );
        }
        dates.add(time);
        return { ...point, time };
      })
      .sort((left, right) => left.time - right.time);
    const first = points[0]!;
    let minimum = first;
    let maximum = first;
    for (const point of points) {
      if (point.v < minimum.v) minimum = point;
      if (point.v > maximum.v) maximum = point;
    }
    return { ...series, points, minimum, maximum };
  });
  let minimumTime = Infinity;
  let maximumTime = -Infinity;
  let minimumValue = Infinity;
  let maximumValue = -Infinity;
  for (const entry of series) {
    minimumTime = Math.min(minimumTime, entry.points[0]!.time);
    maximumTime = Math.max(maximumTime, entry.points[entry.points.length - 1]!.time);
    minimumValue = Math.min(minimumValue, entry.minimum.v);
    maximumValue = Math.max(maximumValue, entry.maximum.v);
  }
  return { series, minimumTime, maximumTime, minimumValue, maximumValue };
}
