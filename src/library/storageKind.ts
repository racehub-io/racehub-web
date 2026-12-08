import { storageChipText } from "../components/ui/copy.ts";
import { browserOnly } from "../runtime.ts";
import type { StorageKind } from "../workspace/openSlot";

type SourceLike = { url?: string } | { blob?: unknown };

const details = {
  reference: "The Parquet files stay in the recorder data folder. This browser keeps an index. The recorder must run to read laps.",
  parquetCopy: "This browser stores a copy of the Parquet files. Your original files are unchanged.",
  textCopy: "This browser stores a normalized copy. It is not the original file.",
  recorderTextCopy: "This browser stores a normalized copy. If this came from the recorder, its original files stay in the recorder data folder.",
  comparison: "A combined copy of the compared recordings.",
} as const;

function isUrlSource(source: SourceLike): boolean {
  return "url" in source && typeof source.url === "string";
}

function sourceSize(source: SourceLike): number | undefined {
  if ("blob" in source && source.blob instanceof Blob) return source.blob.size;
  const size: unknown = "size" in source ? source.size : undefined;
  return typeof size === "number" && Number.isSafeInteger(size) && size >= 0 ? size : undefined;
}

export function storageKindOf(sources: ReadonlyArray<SourceLike> | undefined): StorageKind {
  return sources?.some(isUrlSource) ? "recorder-reference" : "browser-copy";
}

export function sourceTotals(sources: ReadonlyArray<SourceLike> | undefined): { partCount?: number; byteSize?: number } {
  if (!sources?.length) return {};
  const sizes = sources.map(sourceSize);
  const known = sizes.every((size): size is number => size !== undefined);
  return known ? { partCount: sources.length, byteSize: sizes.reduce((total, size) => total + size, 0) } : { partCount: sources.length };
}

function textDetail(origin: "comparison" | undefined): string {
  if (origin === "comparison") return details.comparison;
  return browserOnly ? details.textCopy : details.recorderTextCopy;
}

export function storageText(kind: StorageKind, format: "json" | "parquet", origin?: "comparison"): { chip: string; detail: string } {
  const chip = storageChipText[kind];
  if (kind === "recorder-reference") return { chip, detail: details.reference };
  return { chip, detail: format === "parquet" ? details.parquetCopy : textDetail(origin) };
}
