import { niceStep } from "../../../analysis/axisTicks.ts";
import { carSlotFromId, formatAge, participantLabel, withUnit as unitText } from "../../../app/format.ts";
import { monitorChannels } from "./monitor.ts";
import type { Measurement, MonitorChannel, MonitorDriver, MonitorState } from "./monitor";
import type { Simulator } from "../../../recorder/types";

export const staleAfterMs = 3000;
export const traceWindowMs = 60_000;
export const traceGapMs = 3000;
export const driverLimit = 256;
export const noPlayerIndex = 255;

export const drivingChannels: readonly MonitorChannel[] = ["speed", "throttle", "brake", "gear", "engine_rpm"];

export type ValueState = "current" | "retained" | "not-received" | "not-sent";
export type SortKey = "position" | "slot" | "name";

export const channelLabels: Record<MonitorChannel, string> = {
  car_position: "Position", lap_number: "Lap", lap_distance: "Lap distance", speed: "Speed",
  throttle: "Throttle", brake: "Brake", gear: "Gear", engine_rpm: "Engine",
};

export const channelUnits: Record<MonitorChannel, string> = {
  car_position: "", lap_number: "", lap_distance: "m", speed: "km/h", throttle: "%", brake: "%", gear: "", engine_rpm: "rpm",
};

export const monitorCopy = {
  notReceived: "Not received",
  noPosition: "No position",
  notSent: "Not sent",
  metadataOnly: "Metadata only",
  old: "old",
  drivingNotReceived: "Driving values not received.",
  drivingNotSent: "Driving values not sent.",
  beforeLine: "before the line",
  you: "YOU",
  yourCar: "YOUR CAR",
  youSpoken: "your car",
  iracingNoPosition: "iRacing does not send race position.",
  iracingPlayerOnly: "iRacing sends this for your car only.",
  limitNative: `Showing the first ${driverLimit} drivers. The recording keeps all of them.`,
  limitSampled: `Showing the first ${driverLimit} drivers.`,
  traceCaption: "Browser receive time. Values are not extrapolated.",
  traceEmpty: `No speed values in the last ${unitText(60, "s")}.`,
  sampledRow: "Sampled row",
  familyNotReported: "Not reported",
  sourceClock: "source",
  rowClock: "row",
} as const;

export const sortLabels: Record<SortKey, string> = { position: "Position", slot: "Car slot", name: "Name" };

export interface ValueView {
  channel: MonitorChannel;
  label: string;
  state: ValueState;
  value?: number;
  text: string;
  unit: string;
  ageMs?: number;
  ageText?: string;
  tag?: string;
  note?: string;
  cardText: string;
  spoken: string;
  clock?: Measurement["clock"];
  sourceTime?: number;
  family?: string;
}

export interface RowAge {
  kind: "driving" | "metadata";
  text: string;
  state?: "current" | "retained";
  ageMs?: number;
  clock?: Measurement["clock"];
}

export type LabelKind = "name" | "slot" | "id";

export interface DriverRowView {
  id: string;
  label: string;
  labelKind: LabelKind;
  slot?: number;
  you: boolean;
  position?: number;
  values: Record<MonitorChannel, ValueView>;
  age: RowAge;
  drivingNote?: string;
}

export interface ColumnView {
  id: "position" | "driver" | "lap" | "lap_distance" | "speed" | "throttle" | "brake" | "gear" | "engine_rpm" | "age";
  header: string;
  unit?: string;
  channel?: MonitorChannel;
  wide: boolean;
  note?: string;
}

export interface FocusedValueLine extends ValueView {
  stateText: string;
}

export interface FocusedDriverView {
  id: string;
  label: string;
  you: boolean;
  headerParts: string[];
  lines: FocusedValueLine[];
}

export interface TracePoint { at: number; value: number }

export interface SpeedTraceView {
  start: number;
  end: number;
  segments: TracePoint[][];
  points: number;
  yMax: number;
  ticks: number[];
  caption: string;
  summary: string;
}

export interface TraceBox { width: number; height: number; left: number; right: number; top: number; bottom: number }

export interface DriverViewOptions { simulator: Simulator; now: number; sort: SortKey }

const f1Families = [
  "Motion", "Session", "Lap data", "Event", "Participants", "Car setups", "Car telemetry", "Car status",
  "Final classification", "Lobby info", "Car damage", "Session history", "Tyre sets", "Motion ex", "Time trial",
];
const rfactorFamilies = ["Telemetry", "Scoring"];

const formatters = new Map<number, Intl.NumberFormat>();

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function fixed(value: number, digits: number): string {
  let formatter = formatters.get(digits);
  if (!formatter) {
    formatter = new Intl.NumberFormat(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });
    formatters.set(digits, formatter);
  }
  return formatter.format(value);
}

export function formatChannelValue(channel: MonitorChannel, value: number): string {
  switch (channel) {
    case "throttle":
    case "brake":
      return fixed(value * 100, 1);
    case "gear":
      return value === -1 ? "R" : value === 0 ? "N" : fixed(value, 0);
    case "speed":
    case "lap_distance":
      return fixed(value, 1);
    default:
      return fixed(value, 0);
  }
}

function withUnit(text: string, unit: string): string {
  return unit ? unitText(text, unit) : text;
}

export function packetFamilyName(simulator: Simulator, family: number | undefined): string {
  if (simulator === "iracing") return "Bridge row";
  const names = simulator === "f1" ? f1Families : rfactorFamilies;
  if (family === undefined || !Number.isInteger(family) || family < 0 || family >= names.length) return monitorCopy.familyNotReported;
  return `${names[family]} (${family})`;
}

function valueFamily(simulator: Simulator, measurement: Measurement): string {
  if (simulator !== "iracing" && measurement.family === undefined && measurement.clock === "row") return monitorCopy.sampledRow;
  return packetFamilyName(simulator, measurement.family);
}

export function carSlot(driver: Pick<MonitorDriver, "id" | "carIndex">): number | undefined {
  return driver.carIndex !== undefined && Number.isInteger(driver.carIndex) && driver.carIndex >= 0
    ? driver.carIndex : carSlotFromId(driver.id);
}

const noSharedNames: ReadonlySet<string> = new Set<string>();

export function sharedDriverNames(drivers: Iterable<Pick<MonitorDriver, "name">>): ReadonlySet<string> {
  const seen = new Set<string>();
  const shared = new Set<string>();
  for (const driver of drivers) {
    const name = driver.name?.trim();
    if (name) (seen.has(name) ? shared : seen).add(name);
  }
  return shared;
}

export function driverLabel(driver: Pick<MonitorDriver, "id" | "name" | "carIndex">, shared = noSharedNames): string {
  const label = participantLabel({ name: driver.name, participantId: driver.id, carIndex: driver.carIndex });
  return shared.has(label) ? `${label} (${participantLabel({ participantId: driver.id, carIndex: driver.carIndex })})` : label;
}

export function labelKind(driver: Pick<MonitorDriver, "id" | "name" | "carIndex">): LabelKind {
  if (driver.name?.trim()) return "name";
  return carSlot(driver) === undefined ? "id" : "slot";
}

export function validPosition(driver: MonitorDriver): number | undefined {
  const value = driver.values.car_position?.value;
  return finite(value) && Number.isInteger(value) && value >= 1 ? value : undefined;
}

function usableMeasurement(driver: MonitorDriver, channel: MonitorChannel): Measurement | undefined {
  const measurement = driver.values[channel];
  if (!measurement || !finite(measurement.value)) return undefined;
  if (channel === "car_position" && validPosition(driver) === undefined) return undefined;
  return measurement;
}

export function playerDriverId(drivers: Iterable<MonitorDriver>, simulator: Simulator): string | undefined {
  let best: MonitorDriver | undefined;
  let tied = false;
  for (const driver of drivers) {
    if (!driver.player) continue;
    if (simulator === "f1" && carSlot(driver) === noPlayerIndex) continue;
    if (!best || driver.time > best.time || driver.time === best.time && driver.receivedAt > best.receivedAt) {
      best = driver;
      tied = false;
    } else if (driver.time === best.time && driver.receivedAt === best.receivedAt) {
      tied = true;
    }
  }
  return best && !tied ? best.id : undefined;
}

export function channelNotSent(simulator: Simulator, channel: MonitorChannel, player: boolean, playerKnown: boolean): boolean {
  if (simulator !== "iracing") return false;
  if (channel === "car_position") return true;
  return playerKnown && !player && drivingChannels.includes(channel);
}

export function valueState(measurement: Measurement | undefined, now: number, notSent = false): ValueState {
  if (!measurement || !finite(measurement.value)) return notSent ? "not-sent" : "not-received";
  return now - measurement.receivedAt <= staleAfterMs ? "current" : "retained";
}

function ageText(ageMs: number, clock: Measurement["clock"]): string {
  return clock === "row" ? `arrived ${formatAge(ageMs)} ago` : `${formatAge(ageMs)} ago`;
}

export interface ValueContext { simulator: Simulator; now: number; you: boolean; playerKnown: boolean }

export function valueView(driver: MonitorDriver, channel: MonitorChannel, context: ValueContext): ValueView {
  const label = channelLabels[channel];
  const unit = channelUnits[channel];
  const measurement = usableMeasurement(driver, channel);
  const notSent = channelNotSent(context.simulator, channel, context.you, context.playerKnown);
  const state = valueState(measurement, context.now, notSent);
  if (!measurement || state === "not-received" || state === "not-sent") {
    const sent = state === "not-sent";
    if (!sent && channel === "car_position" && finite(driver.values.car_position?.value)) {
      return { channel, label, state, unit, text: monitorCopy.noPosition, cardText: monitorCopy.noPosition, spoken: monitorCopy.noPosition };
    }
    return {
      channel, label, state, unit, text: sent ? monitorCopy.notSent : monitorCopy.notReceived,
      cardText: `${label} ${sent ? "not sent" : "not received"}`,
      spoken: sent ? `${label} not sent by this source` : `${label} not received`,
    };
  }
  const ageMs = Math.max(0, context.now - measurement.receivedAt);
  const text = formatChannelValue(channel, measurement.value);
  const shown = withUnit(text, unit);
  const retained = state === "retained";
  return {
    channel, label, state, unit, text, value: measurement.value, ageMs, ageText: ageText(ageMs, measurement.clock),
    ...(retained ? { tag: `old ${formatAge(ageMs)}` } : {}),
    ...(channel === "lap_distance" && measurement.value < 0 ? { note: monitorCopy.beforeLine } : {}),
    cardText: shown,
    spoken: retained ? `${shown}, ${monitorCopy.old}, last new value ${formatAge(ageMs)} ago` : `${shown}, current`,
    clock: measurement.clock, sourceTime: measurement.time, family: valueFamily(context.simulator, measurement),
  };
}

export function newestDrivingValue(driver: MonitorDriver): Measurement | undefined {
  let newest: Measurement | undefined;
  for (const channel of drivingChannels) {
    const measurement = usableMeasurement(driver, channel);
    if (measurement && (!newest || measurement.receivedAt > newest.receivedAt)) newest = measurement;
  }
  return newest;
}

export function rowAge(driver: MonitorDriver, now: number): RowAge {
  const newest = newestDrivingValue(driver);
  if (!newest) return { kind: "metadata", text: monitorCopy.metadataOnly };
  const ageMs = Math.max(0, now - newest.receivedAt);
  return { kind: "driving", ageMs, clock: newest.clock, state: ageMs <= staleAfterMs ? "current" : "retained", text: ageText(ageMs, newest.clock) };
}

function drivingNote(values: Record<MonitorChannel, ValueView>): string | undefined {
  const states = drivingChannels.map(channel => values[channel].state);
  if (states.every(state => state === "not-received")) return monitorCopy.drivingNotReceived;
  if (states.every(state => state === "not-sent")) return monitorCopy.drivingNotSent;
  return undefined;
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareSlots(a: MonitorDriver, b: MonitorDriver): number {
  const left = carSlot(a);
  const right = carSlot(b);
  if (left !== undefined && right !== undefined && left !== right) return left - right;
  if (left === undefined && right !== undefined) return 1;
  if (left !== undefined && right === undefined) return -1;
  return compareIds(a.id, b.id);
}

function comparePositions(a: MonitorDriver, b: MonitorDriver): number {
  const left = validPosition(a);
  const right = validPosition(b);
  if (left !== undefined && right !== undefined && left !== right) return left - right;
  if (left === undefined && right !== undefined) return 1;
  if (left !== undefined && right === undefined) return -1;
  return compareSlots(a, b);
}

function compareNames(a: MonitorDriver, b: MonitorDriver): number {
  const order = driverLabel(a).localeCompare(driverLabel(b), undefined, { numeric: true, sensitivity: "base" });
  return order || compareSlots(a, b);
}

const comparators: Record<SortKey, (a: MonitorDriver, b: MonitorDriver) => number> = {
  position: comparePositions, slot: compareSlots, name: compareNames,
};

export function sortDrivers(drivers: Iterable<MonitorDriver>, key: SortKey): MonitorDriver[] {
  return Array.from(drivers).sort(comparators[key]);
}

export function hasPositions(drivers: Iterable<MonitorDriver>): boolean {
  for (const driver of drivers) if (validPosition(driver) !== undefined) return true;
  return false;
}

export function sortOptions(simulator: Simulator): Array<{ value: SortKey; label: string }> {
  const keys: SortKey[] = simulator === "iracing" ? ["slot", "name"] : ["position", "slot", "name"];
  return keys.map(value => ({ value, label: sortLabels[value] }));
}

export function defaultSort(drivers: Iterable<MonitorDriver>, simulator: Simulator): SortKey {
  return simulator !== "iracing" && hasPositions(drivers) ? "position" : "slot";
}

export function effectiveSort(chosen: SortKey | undefined, drivers: Iterable<MonitorDriver>, simulator: Simulator): SortKey {
  return chosen && sortOptions(simulator).some(option => option.value === chosen) ? chosen : defaultSort(drivers, simulator);
}

export function driverRow(driver: MonitorDriver, context: ValueContext, shared = noSharedNames): DriverRowView {
  const values = Object.fromEntries(monitorChannels.map(channel => [channel, valueView(driver, channel, context)])) as Record<MonitorChannel, ValueView>;
  const position = validPosition(driver);
  const slot = carSlot(driver);
  const note = drivingNote(values);
  return {
    id: driver.id, label: driverLabel(driver, shared), labelKind: labelKind(driver), you: context.you, values, age: rowAge(driver, context.now),
    ...(slot !== undefined ? { slot } : {}), ...(position !== undefined ? { position } : {}), ...(note ? { drivingNote: note } : {}),
  };
}

export function driverRows(monitor: MonitorState, options: DriverViewOptions): DriverRowView[] {
  const player = playerDriverId(monitor.drivers.values(), options.simulator);
  const context = { simulator: options.simulator, now: options.now, playerKnown: player !== undefined };
  const shared = sharedDriverNames(monitor.drivers.values());
  return sortDrivers(monitor.drivers.values(), options.sort)
    .map(driver => driverRow(driver, { ...context, you: driver.id === player }, shared));
}

export function defaultSelection(rows: readonly DriverRowView[]): string | undefined {
  return rows.find(row => row.you)?.id ?? rows[0]?.id;
}

export function resolveSelection(selected: string | undefined, rows: readonly DriverRowView[]): string | undefined {
  return selected !== undefined && rows.some(row => row.id === selected) ? selected : defaultSelection(rows);
}

export function tableColumns(simulator: Simulator): ColumnView[] {
  const playerOnly = simulator === "iracing" ? { note: monitorCopy.iracingPlayerOnly } : {};
  const columns: ColumnView[] = [
    { id: "position", header: "Pos", channel: "car_position", wide: false },
    { id: "driver", header: "Driver", wide: false },
    { id: "lap", header: "Lap", channel: "lap_number", wide: false },
    { id: "lap_distance", header: "Lap dist", unit: "m", channel: "lap_distance", wide: true },
    { id: "speed", header: "Speed", unit: "km/h", channel: "speed", wide: false, ...playerOnly },
    { id: "throttle", header: "Throttle", unit: "%", channel: "throttle", wide: false, ...playerOnly },
    { id: "brake", header: "Brake", unit: "%", channel: "brake", wide: false, ...playerOnly },
    { id: "gear", header: "Gear", channel: "gear", wide: false, ...playerOnly },
    { id: "engine_rpm", header: "Engine", unit: "rpm", channel: "engine_rpm", wide: true, ...playerOnly },
    { id: "age", header: "Age", wide: false },
  ];
  return simulator === "iracing" ? columns.filter(column => column.id !== "position") : columns;
}

export function tableNotes(simulator: Simulator, driverCount: number, engine: "native" | "javascript" | null | undefined): string[] {
  const notes: string[] = [];
  if (simulator === "iracing") notes.push(monitorCopy.iracingNoPosition);
  if (driverCount >= driverLimit) notes.push(engine === "native" ? monitorCopy.limitNative : monitorCopy.limitSampled);
  return notes;
}

function stateText(view: ValueView): string {
  if (view.state === "current") return "current";
  if (view.state === "retained") return view.tag ?? "old";
  return view.text;
}

function headerPart(name: string, view: ValueView): string[] {
  if (view.state !== "current" && view.state !== "retained") return [];
  return [view.tag ? `${name} ${view.text} ${view.tag}` : `${name} ${view.text}`];
}

export function focusedDriver(row: DriverRowView): FocusedDriverView {
  const headerParts = [
    ...(row.slot !== undefined ? [`Car slot ${row.slot}`] : []),
    ...headerPart("Pos", row.values.car_position),
    ...headerPart("Lap", row.values.lap_number),
  ];
  return {
    id: row.id, label: row.label, you: row.you, headerParts,
    lines: monitorChannels.map(channel => ({ ...row.values[channel], stateText: stateText(row.values[channel]) })),
  };
}

export function speedTrace(driver: MonitorDriver | undefined, now: number): SpeedTraceView {
  const start = now - traceWindowMs;
  const points = (driver?.speed ?? []).filter(point => point.at >= start && point.at <= now && finite(point.value))
    .map(point => ({ at: point.at, value: point.value }));
  const segments: TracePoint[][] = [];
  points.forEach((point, index) => {
    if (!index || point.at - points[index - 1].at > traceGapMs) segments.push([point]);
    else segments[segments.length - 1].push(point);
  });
  const max = points.reduce((highest, point) => Math.max(highest, point.value), 0);
  const step = max > 0 ? niceStep(max, 4) : 1;
  const yMax = Math.max(step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, index) => index * step);
  const latest = points[points.length - 1];
  const summary = latest
    ? `${points.length} ${points.length === 1 ? "point" : "points"} in the last ${unitText(60, "s")}. Latest ${withUnit(formatChannelValue("speed", latest.value), channelUnits.speed)}.`
    : monitorCopy.traceEmpty;
  return { start, end: now, segments, points: points.length, yMax, ticks, caption: monitorCopy.traceCaption, summary };
}

export function traceBox(width: number): TraceBox {
  return { width: Math.max(160, Math.round(width)), height: 150, left: 36, right: 8, top: 20, bottom: 22 };
}

export function valueWithUnit(view: ValueView): string {
  return view.state === "current" || view.state === "retained" ? withUnit(view.text, view.unit) : view.text;
}

export function labelledSpoken(view: ValueView): string {
  const present = view.state === "current" || view.state === "retained";
  const spoken = present ? `${view.label} ${view.spoken}` : view.spoken;
  return view.note ? `${spoken}, ${view.note}` : spoken;
}

export function focusedStateLine(line: FocusedValueLine): string | undefined {
  if (line.state === "current") return line.ageText ? `${line.stateText}, ${line.ageText}` : line.stateText;
  if (line.state === "retained") return line.stateText;
  return undefined;
}

export function valueDetail(view: ValueView): string | undefined {
  if (view.sourceTime === undefined || !finite(view.sourceTime)) return undefined;
  const clock = view.clock === "row" ? monitorCopy.rowClock : monitorCopy.sourceClock;
  return [`source time ${unitText(fixed(view.sourceTime, 3), "s")}`, `clock ${clock}`, ...(view.family ? [view.family] : [])].join(" - ");
}

export function columnNotes(columns: readonly ColumnView[], notes: readonly string[]): string[] {
  const all = [...notes, ...columns.flatMap(column => column.note ? [column.note] : [])];
  return all.filter((note, index) => all.indexOf(note) === index);
}

export function rovingTarget(key: string, index: number, count: number, pageSize: number): number | undefined {
  if (count <= 0) return undefined;
  const last = count - 1;
  const from = Math.min(Math.max(index, 0), last);
  switch (key) {
    case "ArrowDown": return Math.min(from + 1, last);
    case "ArrowUp": return Math.max(from - 1, 0);
    case "Home": return 0;
    case "End": return last;
    case "PageDown": return Math.min(from + pageSize, last);
    case "PageUp": return Math.max(from - pageSize, 0);
    default: return undefined;
  }
}
