import { formatCount } from "../app/format.ts";

export type ParquetReadPhase = "idle" | "reading" | "done" | "error";

export interface ReadStatus {
  progress: string;
  error: string;
}

const loadedPrefix = "Loaded ";

export const parquetReadCopy = {
  selectLap: "Select a lap to read its Parquet samples.",
  loading: "Loading selected Parquet laps...",
  loaded: (count: number) => `${loadedPrefix}${formatCount(count)} selected samples.`,
  failed: "Could not load the selected laps.",
} as const;

export function parquetReadPhase(status: ReadStatus): ParquetReadPhase {
  if (status.error) return "error";
  if (!status.progress || status.progress === parquetReadCopy.selectLap) return "idle";
  return status.progress.startsWith(loadedPrefix) ? "done" : "reading";
}

export function selectionKey(lapIds: readonly string[]): string {
  return [...lapIds].sort().join("\n");
}

export function missingLaps(loaded: ReadonlySet<string>, lapIds: readonly string[]): string[] {
  return lapIds.filter(id => !loaded.has(id));
}

export function rowsForSelection<T extends { lapId?: string }>(rows: readonly T[], lapIds: readonly string[]): T[] {
  const wanted = new Set(lapIds);
  return rows.filter(row => row.lapId !== undefined && wanted.has(row.lapId));
}

export function readPending(phase: ParquetReadPhase, missingLaps: number): boolean {
  if (phase === "reading") return true;
  return phase !== "error" && missingLaps > 0;
}
