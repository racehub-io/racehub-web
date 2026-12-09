import { samplePoints } from "../components/Canvas/LineChartPanel/analysis.ts";
import type { Point } from "../components/Canvas/LineChartPanel/analysis";
import type { XRange } from "./types";

export const pointsPerPixel = 2;
export const minimumSegmentPoints = 4;

function firstAtOrAfter(points: Point[], x: number): number {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (points[middle].x < x) low = middle + 1; else high = middle;
  }
  return low;
}

function lastAtOrBefore(points: Point[], x: number): number {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (points[middle].x <= x) low = middle + 1; else high = middle;
  }
  return low - 1;
}

export function sliceToRange(points: Point[], range?: XRange, edges = true): Point[] {
  if (!range || !points.length) return points;
  const first = firstAtOrAfter(points, range.x0);
  const last = lastAtOrBefore(points, range.x1);
  if (first > last) {
    const spans = first > 0 && first < points.length && points[first - 1].x < range.x0 && points[first].x > range.x1;
    return edges && spans ? points.slice(first - 1, first + 1) : [];
  }
  return points.slice(edges ? Math.max(0, first - 1) : first, edges ? Math.min(points.length, last + 2) : last + 1);
}

export function pointBudget(plotWidth: number): number {
  return Math.max(minimumSegmentPoints, Math.round(Math.max(0, plotWidth) * pointsPerPixel));
}

export function visiblePoints(segments: Point[][], range: XRange | undefined, plotWidth: number, edges = true): Point[][] {
  const sliced = segments.map(points => sliceToRange(points, range, edges)).filter(points => points.length > 0);
  const total = sliced.reduce((count, points) => count + points.length, 0);
  const budget = pointBudget(plotWidth);
  return sliced.map(points => samplePoints(points, Math.max(minimumSegmentPoints, Math.floor(budget * points.length / total))));
}
