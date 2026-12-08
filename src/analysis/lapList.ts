import { formatCount } from "../app/format.ts";
import type { Lap } from "../types";
import { driverLabel, lapMatchesSearch, noSharedNames } from "./lapLabels.ts";
import type { SharedNames } from "./lapLabels.ts";

export type LapOrder = "recording" | "time";

export interface LapFilter {
  query: string;
  driver: string;
  completeValidOnly: boolean;
  order: LapOrder;
}

export interface LapGroup {
  participantId: string;
  label: string;
  laps: Lap[];
}

export type LapListItem =
  | { kind: "driver"; key: string; label: string; count: number }
  | { kind: "lap"; key: string; lap: Lap };

export const lapListCopy = {
  title: "Laps",
  selected: (count: number) => `Selected (${formatCount(count)})`,
  search: "Search laps",
  driver: "Driver",
  allDrivers: "All drivers",
  order: "Order",
  recordingOrder: "Recording",
  timeOrder: "Complete, then shortest",
  completeOnly: "Complete valid laps only",
  noComplete: "No complete valid lap in this session.",
  none: "No lap segments in this recording.",
  noMatch: "No lap matches these filters.",
  hide: "Hide",
  show: "Show laps",
  open: (count: number) => `Laps (${formatCount(count)})`,
  listLabel: "Lap segments",
  reference: "Set as reference",
  isReference: "Reference lap",
  colour: "Colour",
  remove: (label: string) => `Remove ${label}`,
  keys: "Up and Down move. Space selects. R sets the reference.",
} as const;

export const activeLapOption = '[data-laps-panel] [role="option"][tabindex="0"]';

export function chipFocusTarget(lapIds: readonly string[], removed: string): string | undefined {
  const index = lapIds.indexOf(removed);
  return index < 0 ? undefined : lapIds[index + 1] ?? lapIds[index - 1];
}

const segments = (count: number) => `${formatCount(count)} lap ${count === 1 ? "segment" : "segments"}`;

export function lapCountText(shown: number, total: number, selected: number): string {
  const count = shown === total ? segments(total) : `${formatCount(shown)} of ${segments(total)}`;
  return `${count} - ${formatCount(selected)} selected`;
}

const compareText = (left: string, right: string) => left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });

export function driverOptions(laps: readonly Lap[], shared: SharedNames = noSharedNames): Array<{ value: string; label: string }> {
  const drivers = new Map<string, string>();
  laps.forEach(lap => { if (!drivers.has(lap.participantId)) drivers.set(lap.participantId, driverLabel(lap, shared)); });
  return Array.from(drivers, ([value, label]) => ({ value, label }))
    .sort((left, right) => compareText(left.label, right.label) || compareText(left.value, right.value));
}

export function hasCompleteValid(laps: readonly Lap[]): boolean {
  return laps.some(lap => lap.isComplete && lap.isValid);
}

export function filterLaps(laps: readonly Lap[], filter: LapFilter, shared: SharedNames = noSharedNames): Lap[] {
  return laps.filter(lap => (!filter.driver || lap.participantId === filter.driver)
    && (!filter.completeValidOnly || (lap.isComplete && lap.isValid))
    && lapMatchesSearch(lap, filter.query, shared));
}

function recordedTime(lap: Lap): number {
  if (lap.isComplete && typeof lap.lapTime === "number" && Number.isFinite(lap.lapTime)) return lap.lapTime;
  const span = (lap.endTime - lap.startTime) * 1000;
  return Number.isFinite(span) ? span : Infinity;
}

function byRecording(left: Lap, right: Lap): number {
  return (left.startTime - right.startTime) || ((left.lapNumber ?? Infinity) - (right.lapNumber ?? Infinity));
}

function byTime(left: Lap, right: Lap): number {
  return Number(right.isComplete) - Number(left.isComplete) || recordedTime(left) - recordedTime(right) || byRecording(left, right);
}

export function groupByDriver(laps: readonly Lap[], order: LapOrder, shared: SharedNames = noSharedNames): LapGroup[] {
  const groups = new Map<string, LapGroup>();
  laps.forEach(lap => {
    const group = groups.get(lap.participantId) ?? { participantId: lap.participantId, label: driverLabel(lap, shared), laps: [] };
    group.laps.push(lap);
    groups.set(lap.participantId, group);
  });
  const sorted = Array.from(groups.values()).sort((left, right) => compareText(left.label, right.label)
    || compareText(left.participantId, right.participantId));
  sorted.forEach(group => group.laps.sort(order === "time" ? byTime : byRecording));
  return sorted;
}

export function lapListItems(groups: readonly LapGroup[]): LapListItem[] {
  return groups.flatMap(group => [
    { kind: "driver" as const, key: `driver:${group.participantId}`, label: group.label, count: group.laps.length },
    ...group.laps.map(lap => ({ kind: "lap" as const, key: lap.lapId, lap })),
  ]);
}

export function nextLapIndex(items: readonly LapListItem[], from: number, direction: 1 | -1): number | undefined {
  for (let index = from + direction; index >= 0 && index < items.length; index += direction) {
    if (items[index].kind === "lap") return index;
  }
  return undefined;
}

export function edgeLapIndex(items: readonly LapListItem[], edge: "first" | "last"): number | undefined {
  return edge === "first" ? nextLapIndex(items, -1, 1) : nextLapIndex(items, items.length, -1);
}
