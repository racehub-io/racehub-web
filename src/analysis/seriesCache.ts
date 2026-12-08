import { channelSegments, deltaSegments } from "../components/Canvas/LineChartPanel/analysis.ts";
import type { AnalysisAxis, Point } from "../components/Canvas/LineChartPanel/analysis";
import type { Lap } from "../types";
import type { LapRows } from "./types";

export interface LapSeries {
  lap: Lap;
  segments: Point[][];
}

export interface SeriesCache {
  axis: AnalysisAxis;
  channel(key: string): LapSeries[];
  delta(referenceId: string | undefined): LapSeries[];
}

export function createSeriesCache(laps: readonly LapRows[], axis: AnalysisAxis): SeriesCache {
  const channels = new Map<string, LapSeries[]>();
  const deltas = new Map<string, LapSeries[]>();
  return {
    axis,
    channel(key) {
      const known = channels.get(key);
      if (known) return known;
      const series = laps.map(entry => ({ lap: entry.lap, segments: channelSegments(entry.rows, axis, key) }));
      channels.set(key, series);
      return series;
    },
    delta(referenceId) {
      const reference = laps.find(entry => entry.lap.lapId === referenceId);
      if (!reference || referenceId === undefined) return [];
      const known = deltas.get(referenceId);
      if (known) return known;
      const series = laps.filter(entry => entry !== reference)
        .map(entry => ({ lap: entry.lap, segments: deltaSegments(entry.rows, reference.rows, axis) }));
      deltas.set(referenceId, series);
      return series;
    },
  };
}
