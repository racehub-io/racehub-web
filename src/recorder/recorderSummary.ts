import { countWithNoun, formatAge, formatCount, formatDateTime, gameName } from "../app/format.ts";
import type { CaptureResult, RecorderSnapshot, Simulator } from "./types";

export const statusFreshMs = 10_000;

export interface RecorderSummary {
  mode: "pages" | "local"; reachable: boolean; recording: boolean; unreachableWhileRecording: boolean;
  lastKnownAt?: number; name: string | null; simulator: Simulator | null; engine: "native" | "javascript" | null;
  rows?: number; lastRowAt?: number; pending: "" | "start" | "stop";
}

export function summarizeRecorder(snapshot: RecorderSnapshot, now: number): RecorderSummary {
  const local = snapshot.mode === "local";
  const status = snapshot.status;
  const fresh = status !== undefined && snapshot.statusAt !== undefined && now - snapshot.statusAt <= statusFreshMs;
  const recording = local && snapshot.reachable && fresh && status?.recording === true;
  const unreachableWhileRecording = local && !recording && snapshot.lastKnownRecording !== undefined;
  const shown = recording || unreachableWhileRecording;
  return {
    mode: snapshot.mode,
    reachable: local && snapshot.reachable,
    recording,
    unreachableWhileRecording,
    ...(snapshot.lastKnownRecording ? { lastKnownAt: snapshot.lastKnownRecording.at } : {}),
    name: recording ? status?.name ?? null : unreachableWhileRecording ? snapshot.lastKnownRecording?.name ?? null : null,
    simulator: shown ? status?.simulator ?? null : null,
    engine: shown ? status?.engine ?? null : null,
    ...(recording && status ? { rows: status.sampleCount } : {}),
    ...(recording && snapshot.rows?.changedAt !== undefined ? { lastRowAt: snapshot.rows.changedAt } : {}),
    pending: snapshot.pending,
  };
}

export type StripContent =
  | { kind: "recording"; lead: string; game?: string; engine?: string; rows?: string; lastRow?: string }
  | { kind: "unreachable"; text: string };

const shortEngine = { native: "Native Parquet", javascript: "Sampled JSON" } as const;

export const stripCopy = {
  confirmStop: "Stop and save",
  saving: "Saving...",
  retry: "Retry now",
} as const;

export function showsStrip(summary: RecorderSummary): boolean {
  return summary.mode === "local" && (summary.recording || summary.unreachableWhileRecording);
}

export function stripContent(summary: RecorderSummary, now: number): StripContent | undefined {
  if (!showsStrip(summary)) return undefined;
  if (summary.unreachableWhileRecording) {
    const at = summary.lastKnownAt === undefined ? "Not received" : formatDateTime(new Date(summary.lastKnownAt).toISOString());
    const what = summary.name ? `recording ${summary.name}` : "recording";
    return { kind: "unreachable",
      text: `Recorder not reachable. Last known state at ${at}: ${what}. The recording continues if the recorder process still runs.` };
  }
  return {
    kind: "recording",
    lead: summary.name ? `Recording ${summary.name}` : "Recording",
    ...(summary.simulator ? { game: gameName(summary.simulator) } : {}),
    ...(summary.engine ? { engine: shortEngine[summary.engine] } : {}),
    ...(summary.rows !== undefined ? { rows: countWithNoun(summary.rows, "row") } : {}),
    ...(summary.lastRowAt !== undefined ? { lastRow: `last row ${formatAge(now - summary.lastRowAt)} ago` } : {}),
  };
}

export function stopConfirmText(name: string | null): string {
  return name ? `Stop recording and save ${name}?` : "Stop recording and save it?";
}

function withoutPeriod(text: string): string {
  return text.replace(/[.\s]+$/, "");
}

export function captureResultText(result: CaptureResult): string {
  switch (result.kind) {
    case "saved": {
      const rows = countWithNoun(result.rows, "row");
      return result.storage === "recorder-reference"
        ? `Saved ${result.name}. ${rows}. The Parquet files stay on the recorder disk. This browser keeps an index.`
        : `Saved ${result.name}. ${rows}. The recorder keeps the original files on disk. This browser keeps a copy.`;
    }
    case "import-failed":
      return `Saved on the recorder disk. Adding it to this browser failed: ${withoutPeriod(result.reason)}.`;
    case "no-rows":
      if (result.engine === "javascript") return "No rows were recorded. The recorder deleted the empty files.";
      return `${result.received === undefined ? "No rows decoded." : `No rows decoded from ${formatCount(result.received)} packets.`} The original packets stay in the recorder folder. Sessions cannot list them yet.`;
    case "stopped-by-recorder":
      return `The recorder stopped this recording: ${withoutPeriod(result.error || "no reason reported")}.`;
  }
}
