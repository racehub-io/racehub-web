import type { Point } from "../components/Canvas/LineChartPanel/analysis";
import { formatChannelValue } from "./channelInfo.ts";
import type { ChannelInfo } from "./channelInfo";
import { formatCount } from "../app/format.ts";
import type { XRange } from "./types";

export interface RangeStats {
  count: number;
  min?: number;
  max?: number;
  mean?: number;
}

export type RangeStatsText =
  | { empty: true; text: string }
  | { empty: false; min: string; max: string; mean: string; count: string; text: string };

export const rangeStatsCopy = {
  empty: "No samples in this range",
  lap: "Lap",
  min: "Min",
  max: "Max",
  mean: "Mean",
  samples: "Samples",
} as const;

const inside = (point: Point, range?: XRange) => !range || (point.x >= range.x0 && point.x <= range.x1);

export function rangeStats(segments: Point[][], range?: XRange): RangeStats {
  let count = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  segments.forEach(points => points.forEach(point => {
    if (!inside(point, range) || !Number.isFinite(point.y)) return;
    count += 1;
    sum += point.y;
    min = Math.min(min, point.y);
    max = Math.max(max, point.y);
  }));
  return count ? { count, min, max, mean: sum / count } : { count: 0 };
}

export function rangeStatsText(stats: RangeStats, info: ChannelInfo): RangeStatsText {
  if (!stats.count || stats.min === undefined || stats.max === undefined || stats.mean === undefined) {
    return { empty: true, text: rangeStatsCopy.empty };
  }
  const min = formatChannelValue(stats.min, info);
  const max = formatChannelValue(stats.max, info);
  const mean = formatChannelValue(stats.mean, info);
  const count = `${formatCount(stats.count)} ${stats.count === 1 ? "sample" : "samples"}`;
  return { empty: false, min, max, mean, count, text: `min ${min}, max ${max}, mean ${mean}, ${count}` };
}
