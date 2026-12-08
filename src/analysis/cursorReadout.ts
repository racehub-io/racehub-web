import { nearestPoint } from "../components/Canvas/LineChartPanel/analysis.ts";
import type { AnalysisAxis, Point } from "../components/Canvas/LineChartPanel/analysis";
import { axisValueText, formatChannelValue } from "./channelInfo.ts";
import type { ChannelInfo } from "./channelInfo";
import { lapChipText, noSharedNames } from "./lapLabels.ts";
import type { SharedNames } from "./lapLabels.ts";
import type { LapSeries } from "./seriesCache";

export type SampleState = "value" | "gap" | "outside";

export type Sample = { state: "value"; point: Point } | { state: "gap" } | { state: "outside" };

export interface ReadoutLine {
  lapId: string;
  label: string;
  reference: boolean;
  state: SampleState;
  value?: string;
  text: string;
}

export interface Readout {
  xText: string;
  lines: ReadoutLine[];
}

export const readoutCopy = {
  atCursor: "At cursor",
  gap: "no sample here (gap)",
  outside: "no sample here",
  noCursor: "Point at a chart, or focus a chart and use the arrow keys.",
  valuesAtCursor: "Values at cursor",
  lap: "Lap",
} as const;

function closest(points: readonly Point[], x: number, tolerance: number): Point | undefined {
  let best: Point | undefined;
  points.forEach(point => {
    const distance = Math.abs(point.x - x);
    if (distance <= tolerance && (!best || distance < Math.abs(best.x - x))) best = point;
  });
  return best;
}

export function sampleAt(segments: readonly Point[][], x: number, tolerance = 0): Sample {
  let best: Point | undefined;
  let low = Infinity;
  let high = -Infinity;
  segments.forEach(points => {
    if (!points.length) return;
    low = Math.min(low, points[0].x);
    high = Math.max(high, points[points.length - 1].x);
    const point = nearestPoint(points, x) ?? (tolerance > 0 ? closest([points[0], points[points.length - 1]], x, tolerance) : undefined);
    if (point && (!best || Math.abs(point.x - x) < Math.abs(best.x - x))) best = point;
  });
  if (best) return { state: "value", point: best };
  return x >= low && x <= high ? { state: "gap" } : { state: "outside" };
}

export function sampleText(sample: Sample, info: ChannelInfo): string {
  if (sample.state === "value") return formatChannelValue(sample.point.y, info);
  return sample.state === "gap" ? readoutCopy.gap : readoutCopy.outside;
}

export function referenceFirst<T extends { lap: { lapId: string } }>(series: readonly T[], referenceId?: string): T[] {
  const reference = series.filter(entry => entry.lap.lapId === referenceId);
  return [...reference, ...series.filter(entry => entry.lap.lapId !== referenceId)];
}

export function readoutLines(series: readonly LapSeries[], x: number, info: ChannelInfo, referenceId?: string, tolerance = 0,
  shared: SharedNames = noSharedNames): ReadoutLine[] {
  return referenceFirst(series, referenceId).map(entry => {
    const reference = entry.lap.lapId === referenceId;
    const label = lapChipText(entry.lap, reference, shared);
    const sample = sampleAt(entry.segments, x, tolerance);
    const value = sample.state === "value" ? formatChannelValue(sample.point.y, info) : undefined;
    return {
      lapId: entry.lap.lapId, label, reference, state: sample.state,
      ...(value === undefined ? {} : { value }),
      text: value === undefined ? `${label}: ${sampleText(sample, info)}` : `${label} ${value}`,
    };
  });
}

export function readout(series: readonly LapSeries[], x: number, axis: AnalysisAxis, info: ChannelInfo, referenceId?: string, tolerance = 0,
  shared: SharedNames = noSharedNames): Readout {
  return { xText: axisValueText(x, axis), lines: readoutLines(series, x, info, referenceId, tolerance, shared) };
}

export function readoutSentence(title: string, value: Readout): string {
  return [`${title}. ${readoutCopy.atCursor} ${value.xText}.`, ...value.lines.map(line => `${line.text}.`)].join(" ");
}
