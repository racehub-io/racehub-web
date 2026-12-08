import type { Point } from "../components/Canvas/LineChartPanel/analysis";
import type { Domain } from "./axisTicks";

export interface PlotBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type Scale = (value: number) => number;

export const plotMargin = { top: 24, right: 16, bottom: 40 } as const;

export function plotBox(width: number, height: number, left: number): PlotBox {
  return {
    left,
    top: plotMargin.top,
    width: Math.max(1, width - left - plotMargin.right),
    height: Math.max(1, height - plotMargin.top - plotMargin.bottom),
  };
}

export function linearScale(domain: Domain, start: number, end: number): Scale {
  const span = domain[1] - domain[0];
  if (!(span > 0)) return () => (start + end) / 2;
  return value => start + (value - domain[0]) / span * (end - start);
}

const round = (value: number) => Math.round(value * 10) / 10;

export function linePath(points: readonly Point[], x: Scale, y: Scale, steps = false): string {
  return points.map((point, index) => {
    if (!index) return `M${round(x(point.x))},${round(y(point.y))}`;
    return steps ? `H${round(x(point.x))}V${round(y(point.y))}` : `L${round(x(point.x))},${round(y(point.y))}`;
  }).join("");
}

export function lineEnd(segments: readonly Point[][]): Point | undefined {
  for (let index = segments.length - 1; index >= 0; index--) {
    const points = segments[index];
    if (points.length) return points[points.length - 1];
  }
  return undefined;
}

export function spreadLabels(ys: readonly number[], gap: number, top: number, bottom: number): number[] {
  const order = ys.map((y, index) => ({ y, index })).sort((left, right) => left.y - right.y);
  const placed: number[] = [];
  order.forEach(({ y }, rank) => placed.push(Math.max(y, rank ? placed[rank - 1] + gap : top)));
  for (let rank = placed.length - 1; rank >= 0; rank--) {
    placed[rank] = Math.min(placed[rank], rank === placed.length - 1 ? bottom : placed[rank + 1] - gap);
  }
  const result = new Array<number>(ys.length);
  order.forEach(({ index }, rank) => { result[index] = placed[rank]; });
  return result;
}

export function clampPosition(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

export function isDot(points: readonly Point[], x: Scale, y: Scale): boolean {
  if (points.length < 2) return true;
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  points.forEach(point => {
    const px = x(point.x);
    const py = y(point.y);
    left = Math.min(left, px);
    right = Math.max(right, px);
    top = Math.min(top, py);
    bottom = Math.max(bottom, py);
  });
  return right - left < 1 && bottom - top < 1;
}
