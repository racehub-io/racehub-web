import { formatBytes, formatCount } from "../app/format.ts";
import { browserOnly } from "../runtime.ts";
import type { TelemetryRow, TelemetrySession } from "../telemetry/data";
import type { ParquetRecording, ReadOptions } from "../telemetry/parquet";
import type { StorageKind } from "../workspace/openSlot";
import { download, downloadLink } from "./download.ts";

export type ExportOptionId = "original-parquet" | "selected-laps-json" | "selected-laps-csv" | "normalized-json" | "normalized-csv";
export interface ExportOption { id: ExportOptionId; label: string; description: string; enabled: boolean; reason?: string }
export interface ExportOptionsInput {
  format: "json" | "parquet"; storage: StorageKind; partCount?: number; byteSize?: number; selectedLapCount: number;
  openInAnalyse: boolean; pagesBuild: boolean; isLivePreview: boolean; isComparison: boolean;
}
export interface Serializers { exportJson(document: TelemetrySession): string; exportCsv(rows: TelemetryRow[]): string }
export interface ExportFile { name: string; content: string; type: string }
export type PartDownload = { kind: "blob"; name: string; blob: Blob } | { kind: "link"; name: string; url: string };
type DocumentExportId = "normalized-json" | "normalized-csv";
type SelectedLapsExportId = "selected-laps-json" | "selected-laps-csv";

export const exportCopy = {
  livePreview: "The live preview is not saved. Export the saved recording instead.",
  selectLaps: "Select laps in Analyse first.",
  pagesReference: "This entry points to a local recorder. Import the original Parquet files here.",
  partsNote: "The recorder's session.json and raw packet archive are not included.",
  multipartNote: "Your browser can ask to allow several downloads. The recorder's session.json and raw packet archive are not included.",
  pagesReferenceRead: "This recording refers to a local recorder. Import the original Parquet file to use it here.",
  missingParquet: "This Parquet session is no longer in the library.",
  missingSession: "This session is no longer in the browser library.",
} as const;

function option(id: ExportOptionId, label: string, description: string, reason?: string): ExportOption {
  return reason ? { id, label, description, enabled: false, reason } : { id, label, description, enabled: true };
}

function originalLabel(partCount: number | undefined, byteSize: number | undefined): string {
  const facts = [
    partCount === undefined ? undefined : `${formatCount(partCount)} ${partCount === 1 ? "file" : "files"}`,
    byteSize === undefined ? undefined : formatBytes(byteSize),
  ].filter((fact): fact is string => fact !== undefined);
  return facts.length ? `Original Parquet parts - ${facts.join(", ")} - unchanged bytes` : "Original Parquet parts - unchanged bytes";
}

export function exportOptions(input: ExportOptionsInput): ExportOption[] {
  if (input.isLivePreview) return [];
  if (input.isComparison) {
    return [
      option("normalized-json", "RaceHub JSON - combined normalized copy", ""),
      option("normalized-csv", "CSV - combined normalized copy", ""),
    ];
  }
  if (input.format === "json") {
    return [option("normalized-json", "RaceHub JSON - normalized copy", ""), option("normalized-csv", "CSV - normalized copy", "")];
  }
  const pagesReference = input.pagesBuild && input.storage === "recorder-reference" ? exportCopy.pagesReference : undefined;
  const lapsReason = pagesReference ?? (input.openInAnalyse && input.selectedLapCount > 0 ? undefined : exportCopy.selectLaps);
  return [
    option("original-parquet", originalLabel(input.partCount, input.byteSize),
      (input.partCount ?? 0) > 1 ? exportCopy.multipartNote : exportCopy.partsNote, pagesReference),
    option("selected-laps-json", "Selected laps as JSON - converted rows", "", lapsReason),
    option("selected-laps-csv", "Selected laps as CSV - converted rows", "", lapsReason),
  ];
}

export function documentFile(id: DocumentExportId, document: TelemetrySession, serializers: Serializers): ExportFile {
  return id === "normalized-json"
    ? { name: `${document.name}.json`, content: serializers.exportJson(document), type: "application/json" }
    : { name: `${document.name}.csv`, content: serializers.exportCsv(document.rows), type: "text/csv" };
}

export function selectedLapsFile(id: SelectedLapsExportId, document: TelemetrySession, rows: TelemetryRow[], serializers: Serializers): ExportFile {
  return id === "selected-laps-json"
    ? { name: `${document.name}-selected-laps.json`, content: serializers.exportJson({ ...document, id: crypto.randomUUID(), rows }), type: "application/json" }
    : { name: `${document.name}-selected-laps.csv`, content: serializers.exportCsv(rows), type: "text/csv" };
}

export function originalPartDownloads(recording: Pick<ParquetRecording, "sources">, pagesBuild: boolean): PartDownload[] {
  if (pagesBuild && recording.sources.some(source => "url" in source)) throw new Error(exportCopy.pagesReferenceRead);
  return recording.sources.map((source): PartDownload => "blob" in source
    ? { kind: "blob", name: source.name, blob: source.blob }
    : { kind: "link", name: source.name, url: source.url });
}

function saveFile(file: ExportFile): void {
  download(file.name, file.content, file.type);
}

function savePart(part: PartDownload): void {
  if (part.kind === "blob") download(part.name, part.blob, "application/vnd.apache.parquet");
  else downloadLink(part.url, part.name);
}

function isDocumentExport(id: ExportOptionId): id is DocumentExportId {
  return id === "normalized-json" || id === "normalized-csv";
}

export async function runDocumentExport(id: DocumentExportId, document: TelemetrySession): Promise<void> {
  const serializers = await import("../telemetry/data");
  saveFile(documentFile(id, document, serializers));
}

export async function runExport(id: ExportOptionId, entryId: string, selectedLapIds: string[], options: ReadOptions = {}): Promise<void> {
  const library = await import("../telemetry/library");
  if (isDocumentExport(id)) {
    const document = await library.getSession(entryId);
    if (!document) throw new Error(exportCopy.missingSession);
    await runDocumentExport(id, document);
    return;
  }
  const recording = await library.getParquet(entryId);
  if (!recording) throw new Error(exportCopy.missingParquet);
  if (id === "original-parquet") {
    originalPartDownloads(recording, browserOnly).forEach(savePart);
    return;
  }
  if (!selectedLapIds.length) throw new Error(exportCopy.selectLaps);
  const [{ readParquetLaps }, { parquetSession }, serializers] = await Promise.all([
    import("../telemetry/parquetClient"), import("../telemetry/parquet"), import("../telemetry/data"),
  ]);
  const rows = await readParquetLaps(recording, selectedLapIds, options);
  saveFile(selectedLapsFile(id, parquetSession(recording.index).document, rows, serializers));
}
