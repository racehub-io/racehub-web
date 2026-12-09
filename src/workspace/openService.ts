import { LOAD_PARTICIPANTS_FILE, SELECT_SESSION } from "../modules/race/actions";
import { previewLapId } from "../analysis/lapStates";
import type { LocalSession, TelemetryRow, TelemetrySession } from "../telemetry/data";
import type { Participant } from "../types";
import type { useStore } from "../modules/context";
import { storageKindOf } from "../library/storageKind";
import { comparisonErrorText, openSlotCopy } from "./openSlot";
import type { OpenEntry } from "./openSlot";

export type LibraryOpenEntry = Extract<OpenEntry, { kind: "library" }>;
export type ComparisonOpenEntry = Extract<OpenEntry, { kind: "comparison" }>;
export type WorkspaceAction =
  | { type: typeof LOAD_PARTICIPANTS_FILE; participants: Participant[] }
  | { type: typeof SELECT_SESSION; session: LocalSession["session"] | undefined; selection?: Partial<LapSelection> | null; live?: boolean; preferredLapId?: string };
export interface LapSelection { lapIds: string[]; colors: Record<string, string>; primaryLapId?: string; axis: "distance" | "time" }
type UIStore = ReturnType<typeof useStore>["store"];
export interface WorkspaceTarget {
  loadRows(rows: TelemetryRow[]): void;
  resetRows(): void;
  dispatch(action: WorkspaceAction): void;
}

const lastOpenedKey = "racehub:last-opened:v1";

export function savedSelection(id: string): Partial<LapSelection> | null | undefined {
  try {
    return JSON.parse(localStorage.getItem(`racehub:selection:${id}`) || "null");
  } catch {
    return undefined;
  }
}

export function readLastOpened(): string | undefined {
  try {
    return localStorage.getItem(lastOpenedKey) || undefined;
  } catch {
    return undefined;
  }
}

export function writeLastOpened(id: string): void {
  try {
    localStorage.setItem(lastOpenedKey, id);
  } catch {
    return;
  }
}

export function currentSelection(store: UIStore): LapSelection {
  return { lapIds: Object.keys(store.selectedLaps), colors: store.selectedLapsColors, primaryLapId: store.primaryLapId, axis: store.analysisAxis };
}

export function selectSession(local: LocalSession, selection: Partial<LapSelection> | null | undefined, target: WorkspaceTarget): void {
  target.dispatch({ type: SELECT_SESSION, selection, session: { ...local.session, name: local.document.name,
    simulator: local.document.simulator, localLaps: local.laps } });
}

export function showSession(local: LocalSession, target: WorkspaceTarget): void {
  const selection = savedSelection(local.document.id);
  target.loadRows(local.rows);
  target.dispatch({ type: LOAD_PARTICIPANTS_FILE, participants: local.participants });
  selectSession(local, selection, target);
}

export function showLivePreview(local: LocalSession, target: WorkspaceTarget): void {
  target.loadRows(local.rows);
  target.dispatch({ type: LOAD_PARTICIPANTS_FILE, participants: local.participants });
  target.dispatch({ type: SELECT_SESSION, session: local.session, live: true, preferredLapId: previewLapId(local.laps, local.rows) });
}

export function clearWorkspace(target: WorkspaceTarget): void {
  target.resetRows();
  target.dispatch({ type: SELECT_SESSION, session: undefined });
  target.dispatch({ type: LOAD_PARTICIPANTS_FILE, participants: [] });
}

export async function readLibraryEntry(id: string): Promise<LibraryOpenEntry | undefined> {
  const library = await import("../telemetry/library");
  const summary = (await library.loadSessions()).find(entry => entry.id === id);
  if (!summary) return undefined;
  if (summary.storage === "parquet") {
    const recording = await library.getParquet(id);
    if (!recording) return undefined;
    const { parquetSession } = await import("../telemetry/parquet");
    return { kind: "library", id, name: recording.index.name, format: "parquet", storage: storageKindOf(recording.sources),
      local: parquetSession(recording.index), parquet: recording };
  }
  const document = await library.getSession(id);
  if (!document) return undefined;
  const { normalizeSession } = await import("../telemetry/data");
  const local = normalizeSession(document);
  return { kind: "library", id, name: local.document.name, format: "json", storage: "browser-copy", local };
}

function sourceIds(local: LocalSession): string[] {
  return Array.from(new Set(local.rows.map(row => row.source_session_id).filter((id): id is string => typeof id === "string" && id !== "")));
}

export async function combineWith(open: TelemetrySession, withId: string): Promise<ComparisonOpenEntry> {
  const [{ getParquet, getSession }, { combineSessions }] = await Promise.all([import("../telemetry/library"), import("../telemetry/data")]);
  const other = await getSession(withId);
  if (!other) throw new Error(await getParquet(withId) ? openSlotCopy.parquetComparison : openSlotCopy.missing);
  let local: LocalSession;
  try {
    local = combineSessions([open, other]);
  } catch (failure) {
    throw new Error(comparisonErrorText(failure instanceof Error ? failure.message : "The comparison failed."), { cause: failure });
  }
  return { kind: "comparison", id: local.document.id, name: local.document.name, saved: false, sourceIds: sourceIds(local), local };
}

export async function saveDocument(document: TelemetrySession): Promise<void> {
  const { saveSession } = await import("../telemetry/library");
  await saveSession(document);
}
