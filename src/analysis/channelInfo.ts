import type { AnalysisAxis } from "../components/Canvas/LineChartPanel/analysis";
import { formatFixed } from "./numbers.ts";

export interface ChannelInfo {
  label: string;
  unit: string;
  unitDeclared: boolean;
  percent?: boolean;
  discrete?: boolean;
}

type ChannelEntry = Omit<ChannelInfo, "unitDeclared">;

const channels: Record<string, ChannelEntry> = {
  speed: { label: "Speed", unit: "km/h" },
  throttle: { label: "Throttle", unit: "%", percent: true },
  brake: { label: "Brake", unit: "%", percent: true },
  steer: { label: "Steering", unit: "ratio" },
  steer_angle: { label: "Steering angle", unit: "°" },
  gear: { label: "Gear", unit: "", discrete: true },
  engine_rpm: { label: "Engine speed", unit: "rpm" },
  lap_time: { label: "Lap time", unit: "ms" },
  last_lap_time: { label: "Last lap time", unit: "ms" },
  current_lap_time: { label: "Current lap time", unit: "s" },
  previous_lap_time: { label: "Previous lap time", unit: "s" },
  lap_distance: { label: "Lap distance", unit: "m" },
  total_distance: { label: "Total distance", unit: "m" },
  track_length: { label: "Track length", unit: "m" },
  tyre_age: { label: "Tyre age", unit: "laps", discrete: true },
  lap_number: { label: "Lap number", unit: "", discrete: true },
  lap_valid: { label: "Lap invalid flag", unit: "state", discrete: true },
  lap_invalid: { label: "Lap invalid flag", unit: "state", discrete: true },
  car_position: { label: "Race position", unit: "", discrete: true },
  drs: { label: "DRS", unit: "state", discrete: true },
  pit_status: { label: "Pit status", unit: "state", discrete: true },
  ers_deploy_mode: { label: "ERS mode", unit: "code", discrete: true },
  tyre_compound: { label: "Tyre compound", unit: "code", discrete: true },
};

export const channelCopy = {
  unitNotDeclared: "Unit not declared",
} as const;

function declaredUnit(parameter: string, simulator?: string): string | undefined {
  if (/^(?:tyres?|brakes?|engine|air|track).*temperature(?:_[a-z]{2})?$/.test(parameter)) return "°C";
  if (/^tyres?_pressure_[a-z]{2}$/.test(parameter)) return simulator === "iracing" ? undefined : "psi";
  if (/^(?:tyres?_wear|tyres?_damage|brake_damage)_[a-z]{2}$/.test(parameter) && simulator === "f1") return "%";
  if (/^world_[xyz]$/.test(parameter)) return "m";
  if (/^g_(?:lateral|longitudinal|vertical)$/.test(parameter)) return "g";
  if (/^ers_.*(?:energy|harvested|deployed)/.test(parameter)) return "J";
  if (/^sector_[123]_time$/.test(parameter)) return "ms";
  if (parameter === "fuel_in_tank" || parameter === "fuel_capacity") return simulator === "f1" ? "kg" : simulator === "rfactor2" ? "L" : undefined;
  return undefined;
}

export function channelDetails(parameter: string, simulator?: string): ChannelInfo {
  if (Object.hasOwn(channels, parameter)) return { ...channels[parameter], unitDeclared: true };
  const label = parameter.replace(/_/g, " ").replace(/^./, value => value.toUpperCase());
  if (parameter === "clutch") return { label, unit: "%", unitDeclared: true, percent: simulator === "rfactor2" || simulator === "iracing" };
  const unit = declaredUnit(parameter, simulator);
  return { label, unit: unit ?? "", unitDeclared: unit !== undefined, discrete: false, percent: false };
}

export function unitText(info: ChannelInfo): string {
  return info.unitDeclared ? info.unit : channelCopy.unitNotDeclared;
}

export function channelTitle(info: ChannelInfo): string {
  if (info.unit) return `${info.label} (${info.unit})`;
  return info.unitDeclared ? info.label : `${info.label} (unit not declared)`;
}

export function displayValue(value: number, info: ChannelInfo): number {
  return info.percent ? value * 100 : value;
}

const unitDigits = new Map<string, number>([["km/h", 1], ["%", 1], ["rpm", 0], ["m", 1]]);

export function formatChannelValue(value: number, info: ChannelInfo): string {
  const text = formatFixed(displayValue(value, info), info.discrete ? 0 : unitDigits.get(info.unit) ?? 2);
  return info.unit ? `${text} ${info.unit}` : text;
}

export interface AxisDetails {
  axis: AnalysisAxis;
  title: string;
  label: string;
  unit: string;
  word: string;
  digits: number;
  other: AnalysisAxis;
}

const axes: Record<AnalysisAxis, AxisDetails> = {
  distance: { axis: "distance", title: "Distance (m)", label: "Distance", unit: "m", word: "lap distance", digits: 1, other: "time" },
  time: { axis: "time", title: "Lap time (s)", label: "Lap time", unit: "s", word: "lap time", digits: 3, other: "distance" },
};

export function axisDetails(axis: AnalysisAxis): AxisDetails {
  return axes[axis];
}

export function formatAxisValue(value: number, axis: AnalysisAxis): string {
  const details = axes[axis];
  return `${formatFixed(value, details.digits)} ${details.unit}`;
}

export function axisValueText(value: number, axis: AnalysisAxis): string {
  return `x = ${formatAxisValue(value, axis)}`;
}

export const axisCopy = {
  timeHelp: "Lap time compares equal elapsed time, not equal track position.",
} as const;
