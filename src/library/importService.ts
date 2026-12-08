import type { Simulator } from "../telemetry/data";
import type { ReadOptions } from "../telemetry/parquet";
import type { StorageKind } from "../workspace/openSlot";
import { fileLabel, importBlocked, importErrorText, importHeadBytes, planImport, progressText } from "./importChecks";
import type { ImportPlan, SelectedFile } from "./importChecks";
import { loadLibraryEntries, markSaved, refreshLibrary } from "./libraryStore";
import type { LibraryEntry } from "./libraryStore";

export interface ImportOptions { simulator?: Simulator; signal?: AbortSignal; onProgress?(text: string): void; onConflict?(existing: LibraryEntry): Promise<"replace" | "keep-both" | "cancel"> }
export type ImportOutcome = { kind: "imported"; id: string; name: string; format: "json" | "parquet"; replaced: boolean; storageChanged?: StorageKind } | { kind: "cancelled" };

const cancelled: ImportOutcome = { kind: "cancelled" };

export async function selectedFile(file: File): Promise<SelectedFile> {
  return { name: file.name, size: file.size, head: new Uint8Array(await file.slice(0, importHeadBytes).arrayBuffer()) };
}

function blockText(plan: ImportPlan): string {
  return plan.issues.filter(issue => issue.severity === "block").map(issue => issue.text).join(" ") || "Select files to import.";
}

function readOptions(options: ImportOptions): ReadOptions {
  const report = options.onProgress;
  return { signal: options.signal, onProgress: report && (message => report(progressText(message))) };
}

function newId(): string {
  return globalThis.crypto?.randomUUID?.() || `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function outcome(id: string, name: string, format: "json" | "parquet", previous: LibraryEntry | undefined, replaced: boolean, storage: StorageKind): ImportOutcome {
  const storageChanged = replaced && previous && previous.storage !== storage ? storage : undefined;
  return storageChanged ? { kind: "imported", id, name, format, replaced, storageChanged } : { kind: "imported", id, name, format, replaced };
}

async function finish(id: string): Promise<void> {
  markSaved(id);
  await refreshLibrary();
}

async function importParts(files: File[], existing: LibraryEntry[], options: ImportOptions): Promise<ImportOutcome> {
  const { importParquetParts } = await import("../telemetry/parquetClient");
  const recording = await importParquetParts(files.map(file => ({ blob: file, name: file.name })), options.simulator, readOptions(options));
  const { id, name } = recording.index;
  const previous = existing.find(entry => entry.id === id);
  await finish(id);
  return outcome(id, name, "parquet", previous, Boolean(previous), "browser-copy");
}

async function importText(file: File, existing: LibraryEntry[], options: ImportOptions): Promise<ImportOutcome> {
  const [{ parseTelemetryFile }, { saveSession }] = await Promise.all([import("../telemetry/data"), import("../telemetry/library")]);
  options.onProgress?.(`Reading ${file.name}`);
  const local = await parseTelemetryFile(file, options.simulator);
  options.signal?.throwIfAborted();
  const previous = existing.find(entry => entry.id === local.document.id);
  const decision = previous && options.onConflict ? await options.onConflict(previous) : "replace";
  if (decision === "cancel") return cancelled;
  options.signal?.throwIfAborted();
  const document = decision === "keep-both" ? { ...local.document, id: newId() } : local.document;
  await saveSession(document);
  await finish(document.id);
  return outcome(document.id, document.name, "json", previous, Boolean(previous) && decision === "replace", "browser-copy");
}

export async function importFiles(files: File[], options: ImportOptions = {}): Promise<ImportOutcome> {
  if (!files.length) return cancelled;
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name));
  const label = fileLabel(sorted.map(file => file.name));
  let plan: ImportPlan;
  try {
    plan = planImport(await Promise.all(sorted.map(selectedFile)));
  } catch (failure) {
    throw new Error(importErrorText(label, failure), { cause: failure });
  }
  if (importBlocked(plan)) throw new Error(blockText(plan));
  try {
    const existing = await loadLibraryEntries();
    options.signal?.throwIfAborted();
    return plan.kind === "parquet-parts" ? await importParts(sorted, existing, options) : await importText(sorted[0], existing, options);
  } catch (failure) {
    if (options.signal?.aborted) return cancelled;
    throw new Error(importErrorText(label, failure), { cause: failure });
  }
}
