import { axisValue, channelValue, recordedChannels } from "../components/Canvas/LineChartPanel/analysis.ts";
import type { AnalysisAxis, AnalysisRow } from "../components/Canvas/LineChartPanel/analysis";
import type { Lap } from "../types";
import { axisDetails, channelDetails, channelTitle, unitText } from "./channelInfo.ts";
import type { ChannelInfo } from "./channelInfo";
import { lapTitle, noSharedNames } from "./lapLabels.ts";
import type { SharedNames } from "./lapLabels.ts";
import type { LapRows } from "./types";

export type ChannelGroupId = "inputs" | "engine" | "tyres" | "brakes" | "timing" | "other" | "context";
export type AvailabilityState = "drawable" | "no-axis" | "none";

export interface ChannelGroup {
  id: ChannelGroupId;
  label: string;
  heading: string;
}

export interface LapChannels {
  lap: Lap;
  valued: Set<string>;
  distance: Set<string>;
  time: Set<string>;
}

export interface LapAvailability {
  lap: Lap;
  state: AvailabilityState;
  otherAxis: boolean;
}

export interface ChannelAvailability {
  key: string;
  axis: AnalysisAxis;
  state: AvailabilityState;
  lapCount: number;
  drawableLaps: number;
  valuedLaps: number;
  otherAxisLaps: number;
  text: string;
  laps: LapAvailability[];
}

export interface CatalogueItem {
  key: string;
  info: ChannelInfo;
  title: string;
  unitText: string;
  group: ChannelGroupId;
  recommended: boolean;
  availability: ChannelAvailability;
}

export interface CatalogueGroup extends ChannelGroup {
  items: CatalogueItem[];
}

export interface ChannelCatalogue {
  axis: AnalysisAxis;
  lapCount: number;
  keys: string[];
  items: CatalogueItem[];
  recommended: CatalogueItem[];
  groups: CatalogueGroup[];
}

export interface ChartReasons {
  headline?: string;
  lines: string[];
}

export const channelGroups: ChannelGroup[] = [
  { id: "inputs", label: "Driver inputs", heading: "Driver inputs" },
  { id: "engine", label: "Speed and engine", heading: "Speed and engine" },
  { id: "tyres", label: "Tyres", heading: "Tyres" },
  { id: "brakes", label: "Brakes", heading: "Brakes" },
  { id: "timing", label: "Timing and position", heading: "Timing and position" },
  { id: "other", label: "Other channels", heading: "Other channels" },
  { id: "context", label: "Context", heading: "Context - not a driving measurement" },
];

export const recommendedChannels = ["speed", "throttle", "brake", "steer", "gear", "engine_rpm"] as const;

export const catalogueCopy = {
  noValues: "No values in the selected laps",
  noLap: "No lap selected.",
} as const;

const groupRules: Array<[ChannelGroupId, RegExp]> = [
  ["context", /^(?:track_length|total_laps|weather|air_temperature|track_temperature|session_type|formula|ai_difficulty|max_rpm|idle_rpm|max_gears|fuel_capacity|network_paused|anti_lock_brakes|traction_control|participant_.+|setup_.+|.+_source_time|.+_assist)$/i],
  ["inputs", /^(?:throttle|brake|steer|steer_angle|clutch|gear|drs)$/i],
  ["brakes", /^(?:brakes?_.+|front_brake_bias)$/i],
  ["tyres", /^(?:tyres?_.+|wheel_.+|surface_type_.+)$/i],
  ["engine", /^(?:speed|engine_.+|ers_.+|fuel_.+|rev_lights_.+)$/i],
  ["timing", /^(?:lap_.+|last_lap_time|current_lap_time|previous_lap_time|calculated_lap_number|total_distance|car_position|grid_position|sector|sector_.+|sector\d.+|pit_.+|num_pit_stops|num_unserved_.+|delta_to_.+|safety_car_delta|speed_trap_.+|result_status|driver_status|penalties|total_warnings|corner_cutting_warnings|world_[xyz])$/i],
];

export function channelGroup(key: string): ChannelGroupId {
  return groupRules.find(([, rule]) => rule.test(key))?.[0] ?? "other";
}

const lapKey = (lapId: string, participantId: string) => `${lapId}\u0000${participantId}`;

export function groupLapRows(rows: AnalysisRow[], laps: Lap[]): LapRows[] {
  const grouped = new Map<string, AnalysisRow[]>();
  laps.forEach(lap => grouped.set(lapKey(lap.lapId, lap.participantId), []));
  rows.forEach(row => {
    if (row.lapId === undefined || row.participantId === undefined) return;
    grouped.get(lapKey(row.lapId, row.participantId))?.push(row);
  });
  grouped.forEach(list => list.sort((left, right) => left.sessionTime - right.sessionTime));
  return laps.map(lap => ({ lap, rows: grouped.get(lapKey(lap.lapId, lap.participantId)) ?? [] }));
}

export function indexLapChannels(laps: LapRows[]): LapChannels[] {
  return laps.map(({ lap, rows }) => {
    const valued = new Set<string>();
    const distance = new Set<string>();
    const time = new Set<string>();
    rows.forEach(row => {
      const onDistance = axisValue(row, "distance") !== undefined;
      const onTime = axisValue(row, "time") !== undefined;
      Object.keys(row).forEach(key => {
        if (channelValue(row, key) === undefined) return;
        valued.add(key);
        if (onDistance) distance.add(key);
        if (onTime) time.add(key);
      });
    });
    return { lap, valued, distance, time };
  });
}

export function channelKeys(index: LapChannels[]): string[] {
  const union = new Set<string>();
  index.forEach(lap => lap.valued.forEach(key => union.add(key)));
  return recordedChannels(Array.from(union, key => ({ [key]: 0 }) as unknown as AnalysisRow));
}

export function resolveChartChannel(parameter: string, keys: readonly string[]): string {
  return parameter === "steer" && !keys.includes("steer") && keys.includes("steer_angle") ? "steer_angle" : parameter;
}

const lapWord = (count: number) => count === 1 ? "lap" : "laps";

function availabilityText(axis: AnalysisAxis, lapCount: number, drawable: number, valued: number, otherAxis: number): string {
  if (!lapCount) return catalogueCopy.noLap;
  if (drawable) return `Values in ${drawable} of ${lapCount} ${lapWord(lapCount)}`;
  if (!valued) return catalogueCopy.noValues;
  const here = axisDetails(axis);
  const other = axisDetails(here.other);
  return otherAxis
    ? `Values, but no ${here.word} in the same rows. Try ${other.label}.`
    : `Values, but no ${here.word} or ${other.word} in the same rows.`;
}

export function channelAvailability(index: LapChannels[], key: string, axis: AnalysisAxis): ChannelAvailability {
  const laps = index.map(lap => {
    const here = (axis === "distance" ? lap.distance : lap.time).has(key);
    const other = (axis === "distance" ? lap.time : lap.distance).has(key);
    const state: AvailabilityState = here ? "drawable" : lap.valued.has(key) ? "no-axis" : "none";
    return { lap: lap.lap, state, otherAxis: other };
  });
  const drawableLaps = laps.filter(lap => lap.state === "drawable").length;
  const valuedLaps = laps.filter(lap => lap.state !== "none").length;
  const otherAxisLaps = laps.filter(lap => lap.otherAxis).length;
  const state: AvailabilityState = drawableLaps ? "drawable" : valuedLaps ? "no-axis" : "none";
  return {
    key, axis, state, lapCount: laps.length, drawableLaps, valuedLaps, otherAxisLaps,
    text: availabilityText(axis, laps.length, drawableLaps, valuedLaps, otherAxisLaps), laps,
  };
}

function byLabel(left: CatalogueItem, right: CatalogueItem): number {
  return left.info.label.localeCompare(right.info.label) || left.key.localeCompare(right.key);
}

export function recommendedKeys(keys: readonly string[]): string[] {
  return recommendedChannels.map(key => resolveChartChannel(key, keys)).filter(key => keys.includes(key));
}

export function buildChannelCatalogue(index: LapChannels[], axis: AnalysisAxis, simulator?: string): ChannelCatalogue {
  const keys = channelKeys(index);
  const recommended = recommendedKeys(keys);
  const items = keys.map(key => {
    const info = channelDetails(key, simulator);
    return {
      key, info, title: channelTitle(info), unitText: unitText(info), group: channelGroup(key),
      recommended: recommended.includes(key), availability: channelAvailability(index, key, axis),
    };
  });
  const byKey = new Map(items.map(item => [item.key, item]));
  return {
    axis, lapCount: index.length, keys, items,
    recommended: recommended.map(key => byKey.get(key)).filter((item): item is CatalogueItem => item !== undefined),
    groups: channelGroups.map(group => ({ ...group, items: items.filter(item => item.group === group.id).sort(byLabel) }))
      .filter(group => group.items.length > 0),
  };
}

export function searchCatalogue(catalogue: ChannelCatalogue, query: string): CatalogueGroup[] {
  const search = query.trim().toLowerCase();
  if (!search) return catalogue.groups;
  return catalogue.groups.map(group => ({
    ...group, items: group.items.filter(item => `${item.info.label} ${item.key}`.toLowerCase().includes(search)),
  })).filter(group => group.items.length > 0);
}

const capital = (text: string) => text.replace(/^./, value => value.toUpperCase());

export function chartReasons(availability: ChannelAvailability, info: ChannelInfo, shared: SharedNames = noSharedNames): ChartReasons {
  const here = axisDetails(availability.axis);
  const other = axisDetails(here.other);
  const lines = availability.laps.filter(lap => lap.state !== "drawable").map(entry => {
    const title = lapTitle(entry.lap, shared);
    if (entry.state === "none") return `${title}: no ${info.label} values.`;
    const tail = entry.otherAxis ? `Try ${other.label}.` : `${capital(other.word)} has none either.`;
    return `${title}: ${info.label} values have no ${here.word} in the same rows. ${tail}`;
  });
  return availability.drawableLaps ? { lines } : { headline: `No ${info.label} line for these laps.`, lines };
}
