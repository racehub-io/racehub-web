import type { Simulator } from "../telemetry/data";
import { fileLabel, importErrorText, importHeadBytes, planImport, progressText } from "./importChecks.ts";
import type { ImportPlan, SelectedFile } from "./importChecks";
import type { LibraryEntry } from "./libraryStore";

export interface ImportOptions { simulator?: Simulator; signal?: AbortSignal; onProgress?(text: string): void; onConflict?(existing: LibraryEntry): Promise<"replace" | "keep-both" | "cancel"> }
export type ImportOutcome = { kind: "imported"; id: string; name: string; format: "json" | "parquet"; replaced: boolean; storageChanged?: "browser-copy" } | { kind: "cancelled" };

const cancelled: ImportOutcome = { kind: "cancelled" };

export async function selectedFile(file: File): Promise<SelectedFile> {
  return { name: file.name, size: file.size, head: new Uint8Array(await file.slice(0, importHeadBytes).arrayBuffer()) };
}

export function blockedText(plan: ImportPlan): string | undefined {
  const blocks = plan.issues.filter(issue => issue.severity === "block").map(issue => issue.text).join(" ");
  return blocks || (plan.kind === "invalid" ? "Select files to import." : undefined);
}

function newId(): string {
  return globalThis.crypto?.randomUUID?.() || `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function readImport(files: File[], plan: ImportPlan, { simulator, signal, onProgress }: ImportOptions) {
  if (plan.kind === "parquet-parts") {
    const { readParquetParts, setParquetCopyId } = await import("../telemetry/parquetClient");
    const recording = await readParquetParts(files.map(file => ({ blob: file, name: file.name })), simulator,
      { signal, onProgress: onProgress && (message => onProgress(progressText(message))) });
    return { format: "parquet" as const, entry: recording.index, recording, setParquetCopyId };
  }
  const { parseTelemetryFile } = await import("../telemetry/data");
  onProgress?.(`Reading ${files[0].name}`);
  return { format: "json" as const, entry: (await parseTelemetryFile(files[0], simulator)).document };
}

export async function importFiles(files: File[], options: ImportOptions = {}): Promise<ImportOutcome> {
  if (!files.length) return cancelled;
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name));
  const label = fileLabel(sorted.map(file => file.name));
  const selected = await Promise.all(sorted.map(selectedFile)).catch(failure => {
    throw new Error(importErrorText(label, failure), { cause: failure });
  });
  const plan = planImport(selected);
  const block = blockedText(plan);
  if (block) throw new Error(block);
  try {
    const [{ saveParquet, saveSession }, { loadLibraryEntries, markSaved, refreshLibrary }] =
      await Promise.all([import("../telemetry/library"), import("./libraryStore")]);
    options.signal?.throwIfAborted();
    const parsed = await readImport(sorted, plan, options);
    const { format, entry } = parsed;
    const previous = (await loadLibraryEntries()).find(item => item.id === entry.id);
    options.signal?.throwIfAborted();
    const decision = previous && await (options.onConflict?.(previous) ?? (format === "parquet" ? "cancel" : "replace"));
    if (decision === "cancel") return cancelled;
    options.signal?.throwIfAborted();
    const id = decision === "keep-both" ? newId() : entry.id;
    const replaced = decision === "replace";
    if (parsed.format === "parquet") {
      if (id !== entry.id) parsed.setParquetCopyId(parsed.recording, id);
      await saveParquet(parsed.recording, replaced && previous ? previous : false);
    } else await saveSession({ ...parsed.entry, id });
    markSaved(id);
    await refreshLibrary();
    const storageChanged = replaced && previous?.storage === "recorder-reference" ? "browser-copy" : undefined;
    return { kind: "imported", id, name: entry.name, format, replaced, ...(storageChanged && { storageChanged }) };
  } catch (failure) {
    if (options.signal?.aborted) return cancelled;
    throw new Error(importErrorText(label, failure), { cause: failure });
  }
}
