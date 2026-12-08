import { countWithNoun, formatBytes, formatCount, formatDateTime } from "../../../app/format.ts";
import { partsCopy, readerErrorText } from "../../../library/importChecks.ts";
import { storageText } from "../../../library/storageKind.ts";
import { RecorderRequestError } from "../../../recorder/recorderApi.ts";
import { storageChipText } from "../../ui/copy.ts";
import { openSlotCopy } from "../../../workspace/openSlot.ts";
import { gameText, trackText } from "./sessionFilters.ts";
import type { ImportPlan } from "../../../library/importChecks";
import type { ImportOutcome } from "../../../library/importService";
import type { LibraryEntry } from "../../../library/libraryStore";
import type { RecorderSessionSummary } from "../../../recorder/types";
import type { Simulator } from "../../../telemetry/data";
import type { ParquetSource } from "../../../telemetry/parquet";
import type { StorageKind } from "../../../workspace/openSlot";

export type EntryOrigin = "comparison" | undefined;
export type PartsCheck = "idle" | "checking" | "available" | "missing" | "unreachable";
export type ImportedOutcome = Extract<ImportOutcome, { kind: "imported" }>;
export interface DriverFact { participantId: string; name?: string }
export interface SessionRowView {
  id: string; name: string; meta: string; storage: StorageKind; chip: string; date: string; dateTime: string;
  isNew: boolean; selected: boolean; openLabel: string;
}
export interface SessionDetailText {
  title: string; line: string; chip: string; format: string; date: string; dateNote: string;
  storageDetail: string; removeNote: string; removeConfirm: string; openLabel: string;
}
export interface PartRow { name: string; size: string; rows: string }
export interface RecorderOnlyRow { id: string; name: string; meta: string; date: string; dateTime: string; addLabel: string }
export interface AddFailure { name: string; reason: string }
export interface RemoveFacts { filesMissing?: boolean }

type DetailEntry = Pick<LibraryEntry, "name" | "simulator" | "trackName" | "createdAt" | "format" | "storage" | "partCount" | "byteSize">;
type CountEntry = Pick<LibraryEntry, "simulator" | "trackName" | "rowCount" | "lapCount">;
type DriverRow = { participantId: string; [channel: string]: unknown };

const shownNames = 10;
const nameMaxLength = 120;
const unreachableMessages = new Set(["The local recorder is not reachable."]);

export const sessionsCopy = {
  heading: "Sessions",
  importFiles: "Import files",
  openInAnalyse: "Open in Analyse",
  export: "Export",
  rename: "Rename",
  remove: "Remove from this browser",
  add: "Add",
  addAll: "Add all",
  newMark: "New",
  back: "Sessions",
  goToLive: "Go to Live",
  addFromRecorder: "Add from recorder",
  retry: "Retry",
  loading: "Reading the library...",
  emptyLocalTitle: "No sessions in this browser yet.",
  emptyLocalText: "Record in Live, add recorder sessions, or import files.",
  emptyPagesTitle: "Import a file to start.",
  emptyPagesText: "Files stay in this browser.",
  emptyPagesRecord: "Recording from a game needs the local app.",
  setupHelp: "How to set it up",
  listHeading: "Sessions in this browser",
  footer: "Sessions stay in this browser. Export a copy before you clear site data.",
  selectPrompt: "Select a session to see its details.",
  missing: openSlotCopy.missing,
  contents: "Contents",
  storage: "Storage",
  compare: "Compare",
  parts: "Parts",
  dateLabel: "Date",
  dateNote: "The recording date when the file has one, otherwise the import time.",
  comparisonDateNote: "The time when the comparison was made.",
  readingDetail: "Reading this session...",
  readFailed: "Cannot read this local session.",
  manifestNote: "Part list from the recorder manifest.",
  fileOrderNote: partsCopy.note,
  recorderLoading: "Reading the recorder sessions...",
  recorderUnreachable: "The recorder is not reachable. Recorder sessions cannot be listed.",
  recorderNoneMissing: "Every recorder session is in this browser.",
  recorderListFailed: "Recorder sessions cannot be listed.",
  recorderNeedsLibrary: "RaceHub cannot read this browser's library. It cannot tell which recorder sessions are missing.",
  filesChecking: "Checking the recorder files...",
  filesMissing: "The recorder files for this session are missing.",
  referenceFilesMissing: "This browser keeps an index. The recorder needs the Parquet files in its data folder to read laps.",
  recorderFilesKept: "RaceHub does not delete recorder files.",
  parquetRowsNote: "The count includes every row in the Parquet parts.",
  recorderNotRunning: "The recorder is not running.",
  filesNotChecked: "The recorder could not check the files for this session.",
  checkAgain: "Check again",
  partFile: "File",
  partSize: "Size",
  partRows: "Rows",
  importTitle: "Import files",
  formats: "RaceHub reads: RaceHub JSON, NDJSON or JSONL, CSV with commas, gzip of these, JSON in a .rhc file, and Parquet. For Parquet, select every part of one recording together.",
  formatsHelp: "File formats",
  accept: ".json,.ndjson,.jsonl,.csv,.pq,.parquet,.gz,.rhc",
  gameLabel: "Game for files without a game field",
  detectGame: "Detect from file",
  importCancelled: "Import cancelled. The source file is unchanged.",
  replace: "Replace",
  keepBoth: "Keep both",
  renameLabel: "Session name",
  saveName: "Save name",
  saving: "Saving...",
  renameEmpty: "Enter a session name.",
  renameLong: `Use ${nameMaxLength} characters or fewer.`,
  nameMaxLength,
  removeFailed: "The local session could not be deleted.",
  compareAction: "Compare with the open session",
} as const;

function withoutPeriod(text: string): string {
  return text.replace(/[.\s]+$/, "");
}

export function rowsText(count: number): string {
  return countWithNoun(count, "row");
}

export function lapSegmentsText(count: number): string {
  return countWithNoun(count, "lap segment");
}

export function openLabel(name: string): string {
  return `${sessionsCopy.openInAnalyse}: ${name}`;
}

export function metaLine(entry: CountEntry): string {
  return [gameText(entry.simulator), trackText(entry.trackName), rowsText(entry.rowCount), lapSegmentsText(entry.lapCount)]
    .filter((part): part is string => part !== undefined).join(" - ");
}

export function sessionRow(entry: LibraryEntry, selectedId: string | undefined): SessionRowView {
  return {
    id: entry.id, name: entry.name, meta: metaLine(entry), storage: entry.storage, chip: storageChipText[entry.storage],
    date: formatDateTime(entry.createdAt), dateTime: entry.createdAt, isNew: entry.isNew, selected: entry.id === selectedId,
    openLabel: openLabel(entry.name),
  };
}

export function formatText(entry: Pick<LibraryEntry, "format" | "partCount" | "byteSize">): string {
  if (entry.format === "json") return "RaceHub JSON";
  return ["Parquet", entry.partCount === undefined ? undefined : countWithNoun(entry.partCount, "part"),
    entry.byteSize === undefined ? undefined : formatBytes(entry.byteSize)].filter((part): part is string => part !== undefined).join(" - ");
}

export function headerLine(entry: Pick<LibraryEntry, "simulator" | "trackName" | "createdAt">): string {
  return [gameText(entry.simulator), trackText(entry.trackName), `${sessionsCopy.dateLabel} ${formatDateTime(entry.createdAt)}`]
    .filter((part): part is string => part !== undefined).join(" - ");
}

function removeKind(entry: Pick<LibraryEntry, "name" | "format" | "storage">, origin: EntryOrigin, filesMissing: boolean): string {
  if (entry.storage === "recorder-reference") {
    return filesMissing ? sessionsCopy.recorderFilesKept : "The recorder files stay on disk. 'Add from recorder' can add it again.";
  }
  if (origin === "comparison") return "The compared recordings are not changed. Export first if you need the combined copy.";
  if (entry.format === "parquet") return "Your original files are not changed. Export first if you need the Parquet copy.";
  return "Your original file is not changed. Export first if you need the normalized copy.";
}

export function removeConfirmText(entry: Pick<LibraryEntry, "name" | "format" | "storage">, origin?: EntryOrigin, facts: RemoveFacts = {}): string {
  return `Remove ${entry.name} from this browser? ${removeKind(entry, origin, facts.filesMissing === true)}`;
}

export function removeNote(entry: Pick<LibraryEntry, "format" | "storage">, origin?: EntryOrigin, filesMissing = false): string {
  if (entry.storage === "recorder-reference") return filesMissing ? sessionsCopy.recorderFilesKept : "The recorder files stay on disk.";
  if (origin === "comparison") return "The compared recordings are not changed.";
  return entry.format === "parquet" ? "Your original files are not changed." : "Your original file is not changed.";
}

export function removedText(entry: Pick<LibraryEntry, "name" | "storage">, filesMissing = false): string {
  if (entry.storage !== "recorder-reference") return `Removed ${entry.name} from this browser.`;
  return `Removed ${entry.name} from this browser. ${filesMissing ? sessionsCopy.recorderFilesKept : "The recorder files stay on disk."}`;
}

function storageDetail(entry: DetailEntry, origin: EntryOrigin, filesMissing: boolean): string {
  return entry.storage === "recorder-reference" && filesMissing
    ? sessionsCopy.referenceFilesMissing : storageText(entry.storage, entry.format, origin).detail;
}

export function detailText(entry: DetailEntry, origin?: EntryOrigin, filesMissing = false): SessionDetailText {
  return {
    title: entry.name, line: headerLine(entry), chip: storageChipText[entry.storage], format: formatText(entry),
    date: formatDateTime(entry.createdAt), dateNote: origin === "comparison" ? sessionsCopy.comparisonDateNote : sessionsCopy.dateNote,
    storageDetail: storageDetail(entry, origin, filesMissing), removeNote: removeNote(entry, origin, filesMissing),
    removeConfirm: removeConfirmText(entry, origin, { filesMissing }), openLabel: openLabel(entry.name),
  };
}

function nameOf(value: unknown): string | undefined {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() || undefined : undefined;
}

export function jsonDrivers(rows: ReadonlyArray<DriverRow>): DriverFact[] {
  const drivers = new Map<string, DriverFact>();
  for (const row of rows) {
    if (drivers.has(row.participantId)) continue;
    const name = nameOf(row.participant_name);
    drivers.set(row.participantId, name ? { participantId: row.participantId, name } : { participantId: row.participantId });
  }
  return Array.from(drivers.values());
}

export function driversText(format: "json" | "parquet", drivers: ReadonlyArray<DriverFact> | number): string {
  const count = typeof drivers === "number" ? drivers : drivers.length;
  if (!count) return "Drivers: Not received.";
  const ids = `Drivers: ${countWithNoun(count, "participant ID")}.`;
  if (format === "parquet") return `${ids} Names are not indexed for Parquet yet.`;
  const names = typeof drivers === "number" ? [] : Array.from(new Set(drivers.map(driver => driver.name).filter((name): name is string => !!name)));
  if (!names.length) return `${ids} The file has no driver names.`;
  const more = names.length - shownNames;
  return `${ids} Names in the file: ${names.slice(0, shownNames).join(", ")}${more > 0 ? ` and ${formatCount(more)} more` : ""}.`;
}

export function contentsLines(entry: Pick<LibraryEntry, "format" | "rowCount" | "lapCount">, drivers?: ReadonlyArray<DriverFact> | number): string[] {
  const rows = entry.format === "parquet" ? `${rowsText(entry.rowCount)}. ${sessionsCopy.parquetRowsNote}` : `${rowsText(entry.rowCount)}.`;
  const lines = [rows, `${lapSegmentsText(entry.lapCount)}. Complete laps show in Analyse.`];
  return drivers === undefined ? lines : [...lines, driversText(entry.format, drivers)];
}

function sourceSize(source: ParquetSource): number {
  return "blob" in source ? source.blob.size : source.size;
}

export function partRows(sources: ReadonlyArray<ParquetSource>, parts: ReadonlyArray<{ rowCount: number }>): PartRow[] {
  return sources.map((source, index) => {
    const rowCount = parts[index]?.rowCount;
    return { name: source.name, size: formatBytes(sourceSize(source)), rows: rowCount === undefined ? "Not received" : rowsText(rowCount) };
  });
}

export function partsNote(storage: StorageKind): string {
  return storage === "recorder-reference" ? sessionsCopy.manifestNote : sessionsCopy.fileOrderNote;
}

export function partsCheckText(check: PartsCheck, recorderReachable: boolean): string | undefined {
  if (check === "checking") return sessionsCopy.filesChecking;
  if (check === "missing") return sessionsCopy.filesMissing;
  if (check === "unreachable") return recorderReachable ? sessionsCopy.filesNotChecked : sessionsCopy.recorderNotRunning;
  return undefined;
}

export function failureReason(failure: unknown): string {
  const message = failure instanceof Error && failure.message ? readerErrorText(failure.message) : "The recorder request failed.";
  return withoutPeriod(message);
}

export function recorderListErrorText(failure: unknown, recorderReachable: boolean): string {
  if (!recorderReachable) return sessionsCopy.recorderUnreachable;
  if (!(failure instanceof Error) || !failure.message) return sessionsCopy.recorderListFailed;
  if (failure instanceof RecorderRequestError) {
    if (failure.status === undefined && unreachableMessages.has(failure.message)) return sessionsCopy.recorderUnreachable;
    if (failure.status !== undefined) return `${sessionsCopy.recorderListFailed} Recorder message: ${failure.message}`;
  }
  return `${sessionsCopy.recorderListFailed} ${readerErrorText(failure.message)}`;
}

export function recorderOnlyRow(session: RecorderSessionSummary): RecorderOnlyRow {
  const rows = typeof session.rowCount === "number" && Number.isFinite(session.rowCount) ? rowsText(session.rowCount) : undefined;
  const track = typeof session.trackName === "string" ? trackText(session.trackName) : undefined;
  const createdAt = typeof session.createdAt === "string" ? session.createdAt : "";
  return {
    id: session.id, name: session.name, addLabel: `Add ${session.name}`, date: formatDateTime(createdAt), dateTime: createdAt,
    meta: [gameText(session.simulator), track, rows].filter((part): part is string => part !== undefined).join(" - "),
  };
}

export function recorderOnlyHeading(count: number | undefined): string {
  const heading = "On the recorder, not in this browser";
  return count === undefined ? heading : `${heading} (${formatCount(count)})`;
}

export function addedText(name: string): string {
  return `Added ${name} to this browser.`;
}

export function addFailedText(failure: AddFailure): string {
  return `Could not add ${failure.name}: ${failure.reason}.`;
}

export function addAllResultText(added: number, failures: ReadonlyArray<AddFailure>): string {
  if (!failures.length) return `Added ${countWithNoun(added, "recorder session")} to this browser.`;
  const others = added === 0 ? "" : added === 1 ? " The other session was added." : " Other sessions were added.";
  return `${failures.map(addFailedText).join(" ")}${others}`;
}

export function recordingNowText(name: string | null): string {
  return `${name ? `Recording ${name} now.` : "Recording now."} It joins the library after Stop and save.`;
}

export function importDoneText(outcome: ImportedOutcome): string {
  if (outcome.replaced && outcome.format === "parquet") {
    return `This recording was already in the library. RaceHub replaced it with the files you chose. It is now a ${storageChipText["browser-copy"].toLowerCase()}.`;
  }
  return outcome.replaced ? `Imported ${outcome.name}. It replaced the session with the same ID.` : `Imported ${outcome.name}.`;
}

export function gameNoteText(chosen: Simulator | undefined, imported: Simulator | undefined): string | undefined {
  const game = gameText(imported);
  return chosen && game && chosen !== imported ? `This file names its game: ${game}. RaceHub did not use the game you chose.` : undefined;
}

export function blockedText(plan: ImportPlan): string | undefined {
  const blocks = plan.issues.filter(issue => issue.severity === "block").map(issue => issue.text);
  if (blocks.length) return blocks.join(" ");
  return plan.kind === "invalid" ? "Select files to import." : undefined;
}

export function renameProblem(value: string): string | undefined {
  const name = value.trim();
  if (!name) return sessionsCopy.renameEmpty;
  return name.length > nameMaxLength ? sessionsCopy.renameLong : undefined;
}

export function renamedText(name: string): string {
  return `Renamed the session to ${name}.`;
}
