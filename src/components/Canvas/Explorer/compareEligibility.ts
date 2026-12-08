import { MAX_ROWS } from "../../../telemetry/data.ts";
import { openSlotCopy } from "../../../workspace/openSlot.ts";
import { sessionsCopy } from "./sessionCopy.ts";
import type { LibraryEntry } from "../../../library/libraryStore";
import type { OpenEntry, OpenSlotState } from "../../../workspace/openSlot";

export type CompareCandidate = Pick<LibraryEntry, "id" | "simulator" | "trackName" | "rowCount" | "format">;
export type CompareBlock =
  | "parquet" | "not-open" | "same-session" | "already-compared" | "different-game" | "track-missing" | "different-track" | "row-limit"
  | "reading" | "unreadable";
export type CompareEligibility = { eligible: true } | { eligible: false; block: CompareBlock; reason: string };
export type CandidateSources = ReadonlySet<string> | "reading" | "unreadable";

type ComparableEntry = Extract<OpenEntry, { kind: "library" | "comparison" }>;
type SourceRow = { [channel: string]: unknown };

export const compareCopy = {
  action: "Compare with the open session",
  notOpen: openSlotCopy.notOpen,
  parquet: openSlotCopy.parquetComparison,
  sameSession: "This session is open in Analyse. Select another session to compare with it.",
  alreadyCompared: "This recording is already in the comparison.",
  differentGame: "Different game.",
  trackMissing: "Track name not recorded.",
  rowLimit: openSlotCopy.comparisonLimit,
  reading: sessionsCopy.readingDetail,
  unreadable: sessionsCopy.readFailed,
} as const;

export function differentTrackText(open: string, candidate: string): string {
  return `Different track. Open: ${open}. This one: ${candidate}.`;
}

function blocked(block: CompareBlock, reason: string): CompareEligibility {
  return { eligible: false, block, reason };
}

function sourceText(value: unknown, fallback: string): string {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() || fallback : fallback;
}

export function comparableEntry(state: OpenSlotState): ComparableEntry | undefined {
  return state.status === "open" && state.entry.kind !== "live-preview" ? state.entry : undefined;
}

export function rowSources(rows: ReadonlyArray<SourceRow>, id: string): Set<string> {
  return new Set(rows.length ? rows.map(row => sourceText(row.source_session_id, id)) : [id]);
}

export function comparisonSources(entry: ComparableEntry): Set<string> {
  return rowSources(entry.local.rows, entry.local.document.id);
}

export function combinedOrigin(sources: ReadonlySet<string>): "comparison" | undefined {
  return sources.size > 1 ? "comparison" : undefined;
}

export function trackMissing(trackName: string): boolean {
  const track = trackName.trim().toLowerCase();
  return !track || /^(unknown|track not recorded)/.test(track);
}

export function savedComparisonOrigin(state: OpenSlotState, id: string): "comparison" | undefined {
  if (state.status !== "open") return undefined;
  const saved = [state.entry, state.returnTo].some(entry => entry?.kind === "comparison" && entry.saved && entry.id === id);
  return saved ? "comparison" : undefined;
}

export function compareEligibility(state: OpenSlotState, candidate: CompareCandidate, sources?: ReadonlySet<string>,
  candidateSources: CandidateSources = new Set([candidate.id])): CompareEligibility {
  if (candidate.format === "parquet") return blocked("parquet", compareCopy.parquet);
  const open = comparableEntry(state);
  if (!open) return blocked("not-open", compareCopy.notOpen);
  if (open.kind === "library" && open.format === "parquet") return blocked("parquet", compareCopy.parquet);
  if (open.id === candidate.id) return blocked("same-session", compareCopy.sameSession);
  const openSources = sources ?? comparisonSources(open);
  const known = typeof candidateSources === "string" ? [candidate.id] : [candidate.id, ...candidateSources];
  if (known.some(id => openSources.has(id))) return blocked("already-compared", compareCopy.alreadyCompared);
  const document = open.local.document;
  if (document.simulator !== candidate.simulator) return blocked("different-game", compareCopy.differentGame);
  if (trackMissing(document.trackName) || trackMissing(candidate.trackName)) return blocked("track-missing", compareCopy.trackMissing);
  if (document.trackName.trim().toLowerCase() !== candidate.trackName.trim().toLowerCase()) {
    return blocked("different-track", differentTrackText(document.trackName.trim(), candidate.trackName.trim()));
  }
  if (open.local.rows.length + candidate.rowCount > MAX_ROWS) return blocked("row-limit", compareCopy.rowLimit);
  if (candidateSources === "reading") return blocked("reading", compareCopy.reading);
  if (candidateSources === "unreadable") return blocked("unreadable", compareCopy.unreadable);
  return { eligible: true };
}
