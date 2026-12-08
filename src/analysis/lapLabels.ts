import { carSlotFromId, participantLabel } from "../app/format.ts";
import type { Lap } from "../types";
import { formatFixed } from "./numbers.ts";

export type LapIdentity = Pick<Lap, "lapNumber" | "startTime" | "participantId" | "participant">;

export const lapLabelCopy = {
  reference: "REF",
  parquetNames: "Names are not indexed for Parquet yet.",
  startNotReceived: "start time not received",
  recording: (number: number) => `Recording ${number}`,
} as const;

export function secondsText(seconds: number): string {
  return `${formatFixed(seconds, 3)} s`;
}

function lapNumber(lap: LapIdentity): number | undefined {
  return typeof lap.lapNumber === "number" && Number.isFinite(lap.lapNumber) ? lap.lapNumber : undefined;
}

function segmentStart(lap: LapIdentity): string | undefined {
  return Number.isFinite(lap.startTime) ? secondsText(lap.startTime) : undefined;
}

function segmentText(lap: LapIdentity, word: string): string {
  const start = segmentStart(lap);
  return start === undefined ? `${word} - ${lapLabelCopy.startNotReceived}` : `${word} from ${start}`;
}

export function lapLabel(lap: LapIdentity): string {
  const number = lapNumber(lap);
  return number === undefined ? segmentText(lap, "Segment") : `L${number}`;
}

export function lapShortLabel(lap: LapIdentity): string {
  const number = lapNumber(lap);
  if (number !== undefined) return `L${number}`;
  const start = segmentStart(lap);
  return start === undefined ? `Seg - ${lapLabelCopy.startNotReceived}` : `Seg ${start}`;
}

export function lapSpokenLabel(lap: LapIdentity): string {
  const number = lapNumber(lap);
  return number === undefined ? lapLabel(lap) : `L${number}, Lap ${number}`;
}

export function recordedName(lap: LapIdentity): string | undefined {
  const name = lap.participant?.name?.trim();
  return name && name !== lap.participantId ? name : undefined;
}

export interface SharedNames extends ReadonlySet<string> {
  readonly recordings?: ReadonlyMap<string, number>;
}

export const noSharedNames: SharedNames = new Set<string>();

function bareSlot(participantId: string): number | undefined {
  return /^\d+$/.test(participantId) ? Number(participantId) : undefined;
}

function slotShortLabel(lap: LapIdentity): string {
  const slot = carSlotFromId(lap.participantId) ?? bareSlot(lap.participantId);
  return slot === undefined ? lap.participantId : `Slot ${slot}`;
}

function nameWith(name: string | undefined, slot: string, lap: LapIdentity, shared: SharedNames): string {
  const recording = shared.recordings?.get(lap.participantId);
  const details = [name && shared.has(name) ? slot : "", recording === undefined ? "" : lapLabelCopy.recording(recording)].filter(Boolean);
  const base = name ?? slot;
  return details.length ? `${base} (${details.join(", ")})` : base;
}

export function driverLabel(lap: LapIdentity, shared: SharedNames = noSharedNames): string {
  return nameWith(recordedName(lap), participantLabel({ participantId: lap.participantId, carIndex: bareSlot(lap.participantId) }), lap, shared);
}

export function driverShortLabel(lap: LapIdentity, shared: SharedNames = noSharedNames): string {
  return nameWith(recordedName(lap), slotShortLabel(lap), lap, shared);
}

function sourceOf(participantId: string): string {
  const index = participantId.indexOf("/");
  return index > 0 ? participantId.slice(0, index) : "";
}

function recordingNumbers(laps: readonly LapIdentity[], names: SharedNames): Map<string, number> {
  const order = new Map<string, number>();
  laps.forEach(lap => {
    const source = sourceOf(lap.participantId);
    if (source && !order.has(source)) order.set(source, order.size + 1);
  });
  const result = new Map<string, number>();
  if (order.size < 2) return result;
  const sources = new Map<string, Set<string>>();
  laps.forEach(lap => {
    const label = driverLabel(lap, names);
    sources.set(label, (sources.get(label) ?? new Set<string>()).add(sourceOf(lap.participantId)));
  });
  laps.forEach(lap => {
    const number = order.get(sourceOf(lap.participantId));
    if (number !== undefined && (sources.get(driverLabel(lap, names))?.size ?? 0) > 1) result.set(lap.participantId, number);
  });
  return result;
}

export function sharedNames(laps: readonly LapIdentity[]): SharedNames {
  const owners = new Map<string, Set<string>>();
  laps.forEach(lap => {
    const name = recordedName(lap);
    if (name) owners.set(name, (owners.get(name) ?? new Set<string>()).add(lap.participantId));
  });
  const names = new Set(Array.from(owners).filter(([, ids]) => ids.size > 1).map(([name]) => name));
  const recordings = recordingNumbers(laps, names);
  return recordings.size ? Object.assign(names, { recordings }) : names;
}

export function lapTitle(lap: LapIdentity, shared: SharedNames = noSharedNames): string {
  const number = lapNumber(lap);
  return `${driverLabel(lap, shared)} ${number === undefined ? segmentText(lap, "segment") : `L${number}`}`;
}

export function lapChipText(lap: LapIdentity, reference: boolean, shared: SharedNames = noSharedNames): string {
  return `${reference ? `${lapLabelCopy.reference} ` : ""}${driverShortLabel(lap, shared)} ${lapShortLabel(lap)}`;
}

export function lapSearchText(lap: LapIdentity, shared: SharedNames = noSharedNames): string {
  const number = lapNumber(lap);
  return [driverLabel(lap, shared), driverShortLabel(lap, shared), lapLabel(lap), number === undefined ? "segment" : `lap ${number}`]
    .join(" ").toLowerCase();
}

export function lapMatchesSearch(lap: LapIdentity, query: string, shared: SharedNames = noSharedNames): boolean {
  const search = query.trim().toLowerCase();
  return !search || lapSearchText(lap, shared).includes(search);
}
