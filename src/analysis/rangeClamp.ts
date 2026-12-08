import type { AnalysisAxis } from "../components/Canvas/LineChartPanel/analysis";
import { axisDetails } from "./channelInfo.ts";
import { formatUpTo } from "./numbers.ts";
import type { XRange } from "./types";

export type Extent = readonly [number, number];

export type RangeChange =
  | { kind: "none" }
  | { kind: "kept"; range: XRange }
  | { kind: "clamped"; range: XRange; message: string }
  | { kind: "cleared"; message: string };

export interface RangeInput {
  range?: XRange;
  error?: string;
}

export const rangeCopy = {
  fullLap: "Full lap",
  notNumber: "Enter From and To as numbers.",
  order: "From must be less than To.",
  outside: "The selected laps do not cover this range.",
} as const;

export function rangeText(range: XRange, axis: AnalysisAxis): string {
  const details = axisDetails(axis);
  const from = formatUpTo(range.x0, details.digits);
  const to = formatUpTo(range.x1, details.digits);
  const joiner = range.x0 < 0 || range.x1 < 0 ? " to " : "-";
  return `${from}${joiner}${to} ${details.unit}`;
}

export function rangeLabel(range: XRange | undefined, axis: AnalysisAxis): string {
  return range ? rangeText(range, axis) : rangeCopy.fullLap;
}

export function rangeChipText(range: XRange | undefined, axis: AnalysisAxis): string {
  return range ? `Range ${rangeText(range, axis)}` : `Range: ${rangeCopy.fullLap}`;
}

export function clearedText(range: XRange, axis: AnalysisAxis): string {
  return `Range cleared: the new laps do not cover ${rangeText(range, axis)}.`;
}

export function clampedText(range: XRange, axis: AnalysisAxis): string {
  return `Range set to ${rangeText(range, axis)} to fit the new laps.`;
}

export function axisChangedText(axis: AnalysisAxis, cleared: { range: boolean; cursor: boolean }): string {
  const parts = [cleared.range ? "range" : "", cleared.cursor ? "cursor" : ""].filter(Boolean);
  const title = axisDetails(axis).title;
  if (!parts.length) return `Axis changed to ${title}.`;
  const what = parts.join(" and ");
  return `Axis changed to ${title}. The ${what} ${parts.length > 1 ? "were" : "was"} cleared.`;
}

const finiteNumber = (value: number) => Number.isFinite(value);

export function normalizeRange(start: number, end: number, extent?: Extent): XRange | undefined {
  if (!finiteNumber(start) || !finiteNumber(end)) return undefined;
  const low = Math.min(start, end);
  const high = Math.max(start, end);
  const x0 = extent ? Math.max(low, extent[0]) : low;
  const x1 = extent ? Math.min(high, extent[1]) : high;
  return x0 < x1 ? { x0, x1 } : undefined;
}

export function clampRange(range: XRange | undefined, extent: Extent | undefined, axis: AnalysisAxis): RangeChange {
  if (!range) return { kind: "none" };
  if (!extent) return { kind: "cleared", message: clearedText(range, axis) };
  const next = normalizeRange(range.x0, range.x1, extent);
  if (!next) return { kind: "cleared", message: clearedText(range, axis) };
  if (next.x0 === range.x0 && next.x1 === range.x1) return { kind: "kept", range };
  return { kind: "clamped", range: next, message: clampedText(next, axis) };
}

function parseBound(text: string, fallback: number): number {
  const trimmed = text.trim();
  return trimmed === "" ? fallback : Number(trimmed);
}

export function rangeFromInputs(fromText: string, toText: string, extent: Extent): RangeInput {
  const start = parseBound(fromText, extent[0]);
  const end = parseBound(toText, extent[1]);
  if (!finiteNumber(start) || !finiteNumber(end)) return { error: rangeCopy.notNumber };
  if (start >= end) return { error: rangeCopy.order };
  const range = normalizeRange(start, end, extent);
  return range ? { range } : { error: rangeCopy.outside };
}
