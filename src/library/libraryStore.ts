import type { SessionSummary } from "../telemetry/library";
import type { ParquetRecording } from "../telemetry/parquet";
import type { StorageKind } from "../workspace/openSlot";
import { sourceTotals, storageKindOf } from "./storageKind";

export interface LibraryEntry extends Omit<SessionSummary, "storage"> { format: "json" | "parquet"; storage: StorageKind; partCount?: number; byteSize?: number; isNew: boolean }
export type StoredEntry = Omit<LibraryEntry, "isNew">;
export interface LibrarySnapshot { entries: LibraryEntry[]; status: "loading" | "ready" | "error"; error?: string }

const savedThisVisit = new Set<string>();
const listeners = new Set<() => void>();
let stored: StoredEntry[] = [];
let snapshot: LibrarySnapshot = { entries: [], status: "loading" };
let started = false;
let latestJob: Promise<void> | undefined;

function publish(next: LibrarySnapshot) {
  snapshot = next;
  listeners.forEach(listener => listener());
}

function withMarks(entries: StoredEntry[]): LibraryEntry[] {
  return entries.map(entry => ({ ...entry, isNew: savedThisVisit.has(entry.id) }));
}

function storedEntry(summary: SessionSummary, recording?: ParquetRecording): StoredEntry {
  const { storage, ...rest } = summary;
  if (storage !== "parquet") return { ...rest, format: "json", storage: "browser-copy" };
  return { ...rest, format: "parquet", storage: storageKindOf(recording?.sources), ...sourceTotals(recording?.sources) };
}

async function readStoredEntries(): Promise<StoredEntry[]> {
  const { getParquet, loadSessions } = await import("../telemetry/library");
  const summaries = await loadSessions();
  return Promise.all(summaries.map(async summary =>
    storedEntry(summary, summary.storage === "parquet" ? await getParquet(summary.id) : undefined)));
}

export async function loadLibraryEntries(): Promise<LibraryEntry[]> {
  return withMarks(await readStoredEntries());
}

function errorText(failure: unknown): string {
  return failure instanceof Error && failure.message ? failure.message : "Cannot read the local session library.";
}

function settle(job: Promise<void>): Promise<void> {
  return job.then(() => (latestJob === job || !latestJob ? undefined : settle(latestJob)));
}

export function refreshLibrary(): Promise<void> {
  started = true;
  const job: Promise<void> = readStoredEntries().then(entries => {
    if (latestJob !== job) return;
    stored = entries;
    publish({ entries: withMarks(entries), status: "ready" });
  }, (failure: unknown) => {
    if (latestJob !== job) return;
    publish({ entries: snapshot.entries, status: "error", error: errorText(failure) });
  });
  latestJob = job;
  return settle(job);
}

export function markSaved(id: string): void {
  savedThisVisit.add(id);
  if (snapshot.status !== "loading") publish({ ...snapshot, entries: withMarks(stored) });
}

function forgetSelection(id: string): void {
  try {
    localStorage.removeItem(`racehub:selection:${id}`);
  } catch {
    return;
  }
}

export async function removeFromLibrary(id: string): Promise<void> {
  const { deleteSession } = await import("../telemetry/library");
  await deleteSession(id);
  forgetSelection(id);
  savedThisVisit.delete(id);
  await refreshLibrary();
}

export function subscribeLibrary(listener: () => void): () => void {
  listeners.add(listener);
  if (!started) void refreshLibrary();
  return () => { listeners.delete(listener); };
}

export function librarySnapshot(): LibrarySnapshot {
  return snapshot;
}
