import { channelValue } from "../components/Canvas/LineChartPanel/analysis.ts";
import type { AnalysisRow } from "../components/Canvas/LineChartPanel/analysis";
import type { Lap } from "../types";
import { recommendedChannels } from "./channelCatalogue.ts";
import { driverLabel, lapSpokenLabel, noSharedNames, secondsText } from "./lapLabels.ts";
import type { SharedNames } from "./lapLabels.ts";

export type LapValidity = "valid" | "invalid" | "not-reported";
export type LapFormat = "json" | "parquet";

export interface LapStateContext {
  simulator?: string;
  format: LapFormat;
  validityReported: boolean;
  pitStatusReported?: boolean;
}

export interface LapState {
  complete: boolean;
  oneSample: boolean;
  recordedSeconds?: number;
  timeText: string;
  partialText?: string;
  validity: LapValidity;
  validityText?: string;
  pitTexts: string[];
  pitNote?: string;
  flags: string[];
}

export const lapStateCopy = {
  partial: "Partial",
  oneSample: "Partial - one sample",
  invalid: "Invalid (game flag)",
  notCounted: "Not counted by the game",
  notReported: "Validity not reported",
  inLap: "In lap",
  outLap: "Out lap",
  pitNotEvaluatedParquet: "In and out laps are not evaluated for Parquet.",
  pitNotReported: "Pit status not reported. In and out laps are not evaluated.",
  referencePartial: "The reference lap is partial. Delta covers only its recorded distance.",
  referenceInvalid: "The reference lap is invalid (game flag).",
  referenceNotCounted: "The reference lap is not counted by the game.",
} as const;

export function partialText(seconds: number): string {
  return `${lapStateCopy.partial} - ${secondsText(seconds)} recorded`;
}

export function lapTimeText(milliseconds: number): string {
  const millis = Math.round(milliseconds);
  const minutes = Math.floor(millis / 60000);
  const seconds = String(Math.floor(millis / 1000) % 60).padStart(2, "0");
  return `${minutes}:${seconds}.${String(millis % 1000).padStart(3, "0")}`;
}

function recordedSpan(lap: Lap): number | undefined {
  const span = lap.endTime - lap.startTime;
  return Number.isFinite(span) && span >= 0 ? span : undefined;
}

function validityOf(lap: Lap, context: LapStateContext): LapValidity {
  if (!lap.isValid) return "invalid";
  return context.validityReported ? "valid" : "not-reported";
}

function validityTextOf(validity: LapValidity, simulator?: string): string | undefined {
  if (validity === "invalid") return simulator === "rfactor2" ? lapStateCopy.notCounted : lapStateCopy.invalid;
  return validity === "not-reported" ? lapStateCopy.notReported : undefined;
}

function partialOf(lap: Lap, span: number | undefined): { text: string; oneSample: boolean } {
  if (lap.rowCount === 1 || (span === 0 && lap.rowCount === undefined)) return { text: lapStateCopy.oneSample, oneSample: true };
  return { text: span === undefined ? lapStateCopy.partial : partialText(span), oneSample: false };
}

function pitOf(lap: Lap, context: LapStateContext): { texts: string[]; note?: string } {
  if (context.format === "parquet") return { texts: [], note: lapStateCopy.pitNotEvaluatedParquet };
  if (context.pitStatusReported === false) return { texts: [], note: lapStateCopy.pitNotReported };
  return { texts: [lap.isInLap ? lapStateCopy.inLap : "", lap.isOutLap ? lapStateCopy.outLap : ""].filter(Boolean) };
}

export function lapState(lap: Lap, context: LapStateContext): LapState {
  const span = recordedSpan(lap);
  const complete = lap.isComplete;
  const partial = complete ? undefined : partialOf(lap, span);
  const validity = validityOf(lap, context);
  const validityText = validityTextOf(validity, context.simulator);
  const pit = pitOf(lap, context);
  const completeTime = complete && typeof lap.lapTime === "number" && Number.isFinite(lap.lapTime) ? lapTimeText(lap.lapTime) : undefined;
  const timeText = partial?.text ?? completeTime ?? (span === undefined ? lapStateCopy.partial : `${secondsText(span)} recorded`);
  return {
    complete,
    oneSample: partial?.oneSample ?? false,
    ...(span === undefined ? {} : { recordedSeconds: span }),
    timeText,
    ...(partial ? { partialText: partial.text } : {}),
    validity,
    ...(validityText ? { validityText } : {}),
    pitTexts: pit.texts,
    ...(pit.note ? { pitNote: pit.note } : {}),
    flags: [complete ? "" : "partial", validity === "invalid" ? (context.simulator === "rfactor2" ? "not counted" : "invalid") : ""].filter(Boolean),
  };
}

export function rowsReportValidity(rows: AnalysisRow[]): boolean {
  return rows.some(row => {
    const value = (row as unknown as Record<string, unknown>).lap_invalid;
    return typeof value === "boolean" || channelValue(row, "lap_invalid") !== undefined;
  });
}

export function rowsReportPitStatus(rows: AnalysisRow[]): boolean {
  return rows.some(row => channelValue(row, "pit_status") !== undefined);
}

export function previewLapId(laps: readonly Lap[], rows: readonly AnalysisRow[]): string | undefined {
  const driven = new Set(rows.filter(row => recommendedChannels.some(key => channelValue(row, key) !== undefined)).map(row => row.lapId));
  const withValues = laps.filter(lap => driven.has(lap.lapId));
  return (withValues.filter(lap => lap.participant?.isPlayer).pop() ?? withValues[withValues.length - 1])?.lapId;
}

export function parquetReportsValidity(columns: string[]): boolean {
  return columns.includes("lap_invalid") || columns.includes("lap_valid");
}

function spokenTime(lap: Lap, state: LapState): string {
  if (state.complete && typeof lap.lapTime === "number" && Number.isFinite(lap.lapTime)) return `lap time ${lapTimeText(lap.lapTime)}`;
  if (state.oneSample) return "one sample";
  return state.recordedSeconds === undefined ? "recorded time not received" : `${secondsText(state.recordedSeconds)} recorded`;
}

export function lapRowName(lap: Lap, state: LapState, marks: { selected: boolean; reference: boolean }, shared: SharedNames = noSharedNames): string {
  return [
    lapSpokenLabel(lap),
    driverLabel(lap, shared),
    spokenTime(lap, state),
    state.complete ? "" : "partial",
    state.validityText ? state.validityText.toLowerCase() : "",
    ...state.pitTexts.map(text => text.toLowerCase()),
    marks.reference ? "reference" : "",
    marks.selected ? "selected" : "",
  ].filter(Boolean).join(", ");
}

export function referenceNotes(state: LapState, simulator?: string): string[] {
  return [
    state.complete ? "" : lapStateCopy.referencePartial,
    state.validity === "invalid" ? (simulator === "rfactor2" ? lapStateCopy.referenceNotCounted : lapStateCopy.referenceInvalid) : "",
  ].filter(Boolean);
}
