import { axisValue, channelRows, finite } from "../components/Canvas/LineChartPanel/analysis.ts";
import type { AnalysisAxis } from "../components/Canvas/LineChartPanel/analysis";
import type { Lap } from "../types";
import type { LapRows } from "./types";

export interface MapPoint {
  x: number;
  y: number;
  at?: number;
}

export interface MapTrack {
  lap: Lap;
  groups: MapPoint[][];
}

export interface MapEligibility {
  eligible: boolean;
  reason?: string;
  partial?: string;
}

export const mapDisplayLimit = 1600;

export const mapCopy = {
  title: "Track map",
  needsLap: "Map: needs a lap.",
  reading: "Map: reading selected laps...",
  noCoordinates: "Map: no world coordinates in these laps.",
  onePoint: "Map: only one recorded point per lap. No path to draw.",
  iracing: "Map: iRacing sends no world coordinates.",
  someMissing: "Some selected laps have no world coordinates.",
  firstPoint: "First recorded point",
  label: "Recorded track paths in world coordinates. Up is negative world Z.",
  controls: "Track map controls",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  panLeft: "Pan left",
  panRight: "Pan right",
  panUp: "Pan up",
  panDown: "Pan down",
  fit: "Fit track",
} as const;

export function mapTracks(laps: readonly LapRows[], axis: AnalysisAxis): MapTrack[] {
  return laps.map(({ lap, rows }) => {
    const groups: MapPoint[][] = [];
    let group: MapPoint[] = [];
    channelRows(rows, "world_x").forEach(row => {
      if (finite(row.world_x) && finite(row.world_z)) {
        const at = axisValue(row, axis);
        group.push(at === undefined ? { x: row.world_x, y: -row.world_z } : { x: row.world_x, y: -row.world_z, at });
      } else if (group.length) {
        groups.push(group);
        group = [];
      }
    });
    if (group.length) groups.push(group);
    return { lap, groups };
  });
}

function hasPath(track: MapTrack): boolean {
  const points = track.groups.flat();
  if (points.length < 2) return false;
  const first = points[0];
  return points.some(point => point.x !== first.x || point.y !== first.y);
}

export function mapEligibility(tracks: readonly MapTrack[], simulator?: string): MapEligibility {
  if (!tracks.length) return { eligible: false, reason: mapCopy.needsLap };
  const located = tracks.filter(track => track.groups.length > 0);
  if (!located.length) return { eligible: false, reason: simulator === "iracing" ? mapCopy.iracing : mapCopy.noCoordinates };
  if (!located.some(hasPath)) return { eligible: false, reason: mapCopy.onePoint };
  return located.length < tracks.length ? { eligible: true, partial: mapCopy.someMissing } : { eligible: true };
}

export function thinPoints(points: readonly MapPoint[], limit = mapDisplayLimit): MapPoint[] {
  const step = Math.max(1, Math.ceil(points.length / limit));
  if (step === 1) return [...points];
  return points.filter((_, index) => index % step === 0 || index === points.length - 1);
}

export function mapBounds(tracks: readonly MapTrack[]): { x: readonly [number, number]; y: readonly [number, number] } | undefined {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  tracks.forEach(track => track.groups.forEach(points => points.forEach(point => {
    left = Math.min(left, point.x);
    right = Math.max(right, point.x);
    top = Math.min(top, point.y);
    bottom = Math.max(bottom, point.y);
  })));
  return left <= right ? { x: [left, right], y: [top, bottom] } : undefined;
}

export function cursorPoints(track: MapTrack): MapPoint[][] {
  const runs: MapPoint[][] = [];
  track.groups.forEach(points => {
    let run: MapPoint[] = [];
    points.forEach(point => {
      const previous = run[run.length - 1];
      if (point.at === undefined || (previous && point.at < (previous.at ?? 0))) {
        if (run.length) runs.push(run);
        run = [];
      }
      if (point.at !== undefined) run.push(point);
    });
    if (run.length) runs.push(run);
  });
  return runs;
}

function nearestInRun(run: readonly MapPoint[], x: number): MapPoint | undefined {
  if (x < (run[0].at ?? 0) || x > (run[run.length - 1].at ?? 0)) return undefined;
  let low = 0;
  let high = run.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if ((run[middle].at ?? 0) <= x) low = middle; else high = middle;
  }
  return Math.abs((run[low].at ?? 0) - x) <= Math.abs((run[high].at ?? 0) - x) ? run[low] : run[high];
}

const distanceTo = (point: MapPoint, x: number) => Math.abs((point.at ?? 0) - x);

export function pointAt(runs: readonly MapPoint[][], x: number, tolerance = 0): MapPoint | undefined {
  let best: MapPoint | undefined;
  runs.forEach(run => {
    if (!run.length) return;
    const ends = [run[0], run[run.length - 1]].filter(point => distanceTo(point, x) <= tolerance);
    const point = nearestInRun(run, x) ?? ends.sort((left, right) => distanceTo(left, x) - distanceTo(right, x))[0];
    if (point && (!best || distanceTo(point, x) < distanceTo(best, x))) best = point;
  });
  return best;
}

export function inRange(points: readonly MapPoint[], range: { x0: number; x1: number }): MapPoint[][] {
  const runs: MapPoint[][] = [];
  let run: MapPoint[] = [];
  points.forEach(point => {
    if (point.at !== undefined && point.at >= range.x0 && point.at <= range.x1) run.push(point);
    else if (run.length) {
      runs.push(run);
      run = [];
    }
  });
  if (run.length) runs.push(run);
  return runs;
}
