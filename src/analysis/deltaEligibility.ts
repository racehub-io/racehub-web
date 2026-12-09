import { deltaSegments, finite } from "../components/Canvas/LineChartPanel/analysis.ts";
import type { AnalysisAxis, AnalysisRow, Point } from "../components/Canvas/LineChartPanel/analysis";
import type { Lap } from "../types";
import { axisDetails } from "./channelInfo.ts";
import { lapTitle, noSharedNames } from "./lapLabels.ts";
import type { SharedNames } from "./lapLabels.ts";
import { formatUpTo } from "./numbers.ts";
import { rangeText } from "./rangeClamp.ts";
import type { LapRows, XRange } from "./types";

export type DeltaLapStatus = "reference" | "shared" | "no-overlap" | "no-lap-fields";

export interface DeltaLapCoverage {
  lap: Lap;
  status: DeltaLapStatus;
  overlap: number;
  from?: number;
  to?: number;
  runs: XRange[];
  text: string;
}

export interface DeltaEligibility {
  eligible: boolean;
  axis: AnalysisAxis;
  reason?: string;
  coverage?: { from: number; to: number; runs: XRange[]; text: string };
  laps: DeltaLapCoverage[];
}

export const deltaCopy = {
  needsTwo: "Delta: needs two laps.",
  reading: "Delta: reading selected laps...",
  needsShared: "Delta: needs two laps with shared measured distance.",
  needsReference: "Delta: needs a reference lap.",
  noFields: (label: string) => `Delta: ${label} has no lap distance and lap time in the same rows.`,
  distanceBelowZero: (label: string) => `Delta: ${label} has lap distance below 0 m in every row with lap time.`,
  timeBelowZero: (label: string) => `Delta: ${label} has lap time below 0 s in every row with lap distance of 0 m or more.`,
  title: "Delta to reference (s)",
  subtitle: "Above 0: slower than the reference at this point.",
  timeAxis: "x = reference lap time.",
  iracing: "Distance derived from lap fraction and the track length rounded to whole metres.",
  reference: (label: string) => `${label}: reference`,
  shared: (label: string, range: string) => `${label}: shared distance ${range}.`,
  runs: (ranges: readonly string[], total: string) => `${ranges.slice(0, -1).join(", ")} and ${ranges[ranges.length - 1]} (${total})`,
  parts: (count: number, from: string, to: string, total: string) => `${total} in ${count} parts between ${from} and ${to}`,
  coverage: (range: string) => `Shared distance ${range}.`,
  noShared: (label: string) => `${label}: no shared distance`,
  lapNoFields: (label: string) => `${label}: no lap distance and lap time in the same rows`,
  lapDistanceBelowZero: (label: string) => `${label}: lap distance below 0 m in every row with lap time`,
  lapTimeBelowZero: (label: string) => `${label}: lap time below 0 s in every row with lap distance of 0 m or more`,
} as const;

export type LapFieldState = "measured" | "missing" | "distance-below-zero" | "time-below-zero";

export function lapFieldState(rows: AnalysisRow[]): LapFieldState {
  const paired = rows.filter(row => finite(row.lap_distance) && finite(row.lap_time));
  if (!paired.length) return "missing";
  const started = paired.filter(row => (row.lap_distance ?? -1) >= 0);
  if (!started.length) return "distance-below-zero";
  return started.some(row => (row.lap_time ?? -1) >= 0) ? "measured" : "time-below-zero";
}

function fieldReason(state: LapFieldState, label: string): string {
  if (state === "distance-below-zero") return deltaCopy.distanceBelowZero(label);
  if (state === "time-below-zero") return deltaCopy.timeBelowZero(label);
  return deltaCopy.noFields(label);
}

function lapFieldText(state: LapFieldState, label: string): string {
  if (state === "distance-below-zero") return deltaCopy.lapDistanceBelowZero(label);
  if (state === "time-below-zero") return deltaCopy.lapTimeBelowZero(label);
  return deltaCopy.lapNoFields(label);
}

function mergeRuns(runs: readonly XRange[]): XRange[] {
  const merged: XRange[] = [];
  [...runs].sort((left, right) => left.x0 - right.x0).forEach(run => {
    const last = merged[merged.length - 1];
    if (last && run.x0 <= last.x1) merged[merged.length - 1] = { x0: last.x0, x1: Math.max(last.x1, run.x1) };
    else merged.push(run);
  });
  return merged;
}

function segmentRuns(segments: Point[][]): XRange[] {
  return mergeRuns(segments.filter(points => points.length > 1)
    .map(points => ({ x0: points[0].x, x1: points[points.length - 1].x })).filter(run => run.x1 > run.x0));
}

const runsTotal = (runs: readonly XRange[]) => runs.reduce((total, run) => total + run.x1 - run.x0, 0);

const maxListedRuns = 3;

function runsText(runs: readonly XRange[]): string {
  if (runs.length === 1) return rangeText(runs[0], "distance");
  const details = axisDetails("distance");
  const total = `${formatUpTo(runsTotal(runs), details.digits)} ${details.unit}`;
  if (runs.length > maxListedRuns) {
    const from = `${formatUpTo(runs[0].x0, details.digits)} ${details.unit}`;
    const to = `${formatUpTo(runs[runs.length - 1].x1, details.digits)} ${details.unit}`;
    return deltaCopy.parts(runs.length, from, to, total);
  }
  return deltaCopy.runs(runs.map(run => rangeText(run, "distance")), total);
}

function lapCoverage(entry: LapRows, reference: LapRows, names: SharedNames): DeltaLapCoverage {
  const label = lapTitle(entry.lap, names);
  if (entry === reference) return { lap: entry.lap, status: "reference", overlap: 0, runs: [], text: deltaCopy.reference(label) };
  const state = lapFieldState(entry.rows);
  if (state !== "measured") return { lap: entry.lap, status: "no-lap-fields", overlap: 0, runs: [], text: lapFieldText(state, label) };
  const runs = segmentRuns(deltaSegments(entry.rows, reference.rows, "distance"));
  if (!runs.length) return { lap: entry.lap, status: "no-overlap", overlap: 0, runs, text: deltaCopy.noShared(label) };
  return {
    lap: entry.lap, status: "shared", overlap: runsTotal(runs), from: runs[0].x0, to: runs[runs.length - 1].x1, runs,
    text: deltaCopy.shared(label, runsText(runs)),
  };
}

export function deltaEligibility(laps: LapRows[], referenceId: string | undefined, axis: AnalysisAxis, names: SharedNames = noSharedNames): DeltaEligibility {
  if (laps.length < 2) return { eligible: false, axis, reason: deltaCopy.needsTwo, laps: [] };
  const reference = laps.find(entry => entry.lap.lapId === referenceId);
  if (!reference) return { eligible: false, axis, reason: deltaCopy.needsReference, laps: [] };
  const state = lapFieldState(reference.rows);
  if (state !== "measured") {
    return { eligible: false, axis, reason: fieldReason(state, lapTitle(reference.lap, names)), laps: laps.map(entry => lapCoverage(entry, reference, names)) };
  }
  const coverage = laps.map(entry => lapCoverage(entry, reference, names));
  const shared = coverage.filter(entry => entry.status === "shared");
  if (!shared.length) return { eligible: false, axis, reason: deltaCopy.needsShared, laps: coverage };
  const runs = mergeRuns(shared.flatMap(entry => entry.runs));
  return {
    eligible: true, axis, laps: coverage,
    coverage: { from: runs[0].x0, to: runs[runs.length - 1].x1, runs, text: deltaCopy.coverage(runsText(runs)) },
  };
}
