import { countWithNoun, formatBytes, formatCount } from "../app/format.ts";
import { browserOnly } from "../runtime.ts";

export interface SelectedFile { name: string; size: number; head: Uint8Array }
export type ImportIssue = { code: "duplicate-name" | "same-size-copy" | "numbering-gap" | "mixed-selection" | "several-text-files" | "raw-f1-packets" | "raw-archive"; severity: "block" | "warn"; text: string; file?: string };
export type ImportPlan =
  | { kind: "parquet-parts"; parts: SelectedFile[]; issues: ImportIssue[] }
  | { kind: "single-text"; file: SelectedFile; issues: ImportIssue[] }
  | { kind: "invalid"; issues: ImportIssue[] };

export const importHeadBytes = 4096;
export const progressAnnounceMs = 5000;

const mixedSelectionText = "Select only Parquet parts from one recording. Import JSON or CSV files one at a time.";
const severalTextText = "Import JSON or CSV files one at a time.";
const recorderNotRunning = "The local recorder is not running.";
const rawArchiveText = "This file holds raw packets from the recorder. The browser reads decoded telemetry only. Import the Parquet parts of this recording instead.";
const rawArchiveMagic = new Set(["F1TEL", "RHRAW"]);
const fetchFailures = new Set(["Failed to fetch", "NetworkError when attempting to fetch resource.", "Load failed"]);
const partPattern = /^part-(\d+)(?:\s*\(\d+\))?\.(?:pq|parquet)$/i;
const copyPattern = /(?:\s*\(\d+\)|[\s_-]+copy(?:\s*\d+)?)(?=\.[^.]+$)/i;

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseObject(text: string): JsonObject | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return isObject(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

function packetFormat(value: JsonObject): number | undefined {
  const { message, packetID, format } = value;
  if (!isObject(message) || message.type !== "Buffer") return undefined;
  if (typeof packetID !== "string" && !Number.isInteger(packetID)) return undefined;
  return typeof format === "number" && Number.isInteger(format) && format > 0 ? format : undefined;
}

export function rawF1PacketFormat(head: Uint8Array): number | undefined {
  const text = new TextDecoder("utf-8").decode(head).replace(/^\uFEFF/, "");
  const line = text.split(/\r?\n/, 1)[0].trim();
  if (!line.startsWith("{")) return undefined;
  const whole = parseObject(line);
  if (whole) return packetFormat(whole);
  const prefix = line.split(/"data"\s*:/, 1)[0].replace(/,\s*$/, "");
  const rebuilt = parseObject(`${prefix}${/\{\s*$/.test(prefix) ? "" : ","}"data":[]}}`);
  return rebuilt ? packetFormat(rebuilt) : undefined;
}

export function isParquetFile(file: Pick<SelectedFile, "name" | "head">): boolean {
  return /\.(?:pq|parquet)$/i.test(file.name) || String.fromCharCode(...file.head.subarray(0, 4)) === "PAR1";
}

function duplicateNames(parts: SelectedFile[]): ImportIssue[] {
  const counts = new Map<string, number>();
  parts.forEach(part => counts.set(part.name, (counts.get(part.name) ?? 0) + 1));
  return Array.from(counts).filter(([, count]) => count > 1).map(([name, count]) => ({
    code: "duplicate-name", severity: "block",
    text: count === 2 ? `Two selected files are both named ${name}. Select each part once.` : `${count} selected files are named ${name}. Select each part once.`,
  }));
}

export function rawPacketAction(pagesBuild: boolean): string {
  return pagesBuild
    ? "Record the game with the local app instead."
    : "Replay the packets to the local recorder, or record the game in Live.";
}

function isUtf8(head: Uint8Array): boolean {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(head, { stream: true });
    return true;
  } catch {
    return false;
  }
}

export function isRawArchive(file: Pick<SelectedFile, "name" | "head">): boolean {
  if (rawArchiveMagic.has(String.fromCharCode(...file.head.subarray(0, 5)))) return true;
  const gzip = file.head[0] === 0x1f && file.head[1] === 0x8b;
  return /\.rhc$/i.test(file.name) && !gzip && !isUtf8(file.head);
}

function rawPacketIssue(file: SelectedFile, pagesBuild: boolean): ImportIssue[] {
  if (isRawArchive(file)) return [{ code: "raw-archive", severity: "block", text: `${file.name}: ${rawArchiveText}` }];
  const format = rawF1PacketFormat(file.head);
  return format === undefined ? [] : [{
    code: "raw-f1-packets", severity: "block",
    text: `${file.name}: This file holds raw F1 UDP packets (format ${format}). The browser reads decoded telemetry only. ${rawPacketAction(pagesBuild)}`,
  }];
}

function sameSizeCopies(parts: SelectedFile[]): ImportIssue[] {
  const groups = new Map<number, SelectedFile[]>();
  parts.forEach(part => groups.set(part.size, [...(groups.get(part.size) ?? []), part]));
  return Array.from(groups.values()).filter(group => group.length > 1).flatMap(group => {
    const names = new Set(group.map(part => part.name));
    const plain = group.filter(part => !copyPattern.test(part.name));
    const original = plain.find(part => partPattern.test(part.name)) ?? plain[0] ?? group[0];
    return group.flatMap((copy): ImportIssue[] => {
      const base = copy.name.replace(copyPattern, "");
      const of = base !== copy.name && names.has(base) ? base : original.name;
      return copy === original || copy.name === of ? [] : [{
        code: "same-size-copy", severity: "warn", file: copy.name, text: `${copy.name} has the same size as ${of}. It can be a duplicate.`,
      }];
    });
  });
}

export function copyFileNames(issues: readonly ImportIssue[]): string[] {
  return Array.from(new Set(issues.flatMap(issue => (issue.code === "same-size-copy" && issue.file ? [issue.file] : []))));
}

function missingRanges(numbers: Set<number>): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  const highest = Math.max(...numbers);
  for (let number = 1; number <= highest; number++) {
    if (numbers.has(number)) continue;
    const last = ranges[ranges.length - 1];
    if (last && last[1] === number - 1) last[1] = number;
    else ranges.push([number, number]);
  }
  return ranges;
}

function numberingGaps(parts: SelectedFile[]): ImportIssue[] {
  const matches = parts.map(part => partPattern.exec(part.name)).filter((match): match is RegExpExecArray => match !== null);
  if (!matches.length) return [];
  const width = Math.max(6, ...matches.map(match => match[1].length));
  const pad = (number: number) => String(number).padStart(width, "0");
  return missingRanges(new Set(matches.map(match => Number(match[1])))).map(([from, to]): ImportIssue => ({
    code: "numbering-gap", severity: "warn",
    text: from === to ? `Part ${pad(from)} is missing from the numbered set.` : `Parts ${pad(from)} to ${pad(to)} are missing from the numbered set.`,
  }));
}

export function planImport(files: SelectedFile[], pagesBuild = browserOnly): ImportPlan {
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name));
  if (!sorted.length) return { kind: "invalid", issues: [] };
  const parquet = sorted.filter(isParquetFile);
  const text = sorted.filter(file => !isParquetFile(file));
  const blocks = [...duplicateNames(parquet), ...text.flatMap(file => rawPacketIssue(file, pagesBuild))];
  if (!text.length) return { kind: "parquet-parts", parts: sorted, issues: [...blocks, ...numberingGaps(sorted), ...sameSizeCopies(sorted)] };
  if (sorted.length === 1) return { kind: "single-text", file: sorted[0], issues: blocks };
  const selection: ImportIssue = parquet.length
    ? { code: "mixed-selection", severity: "block", text: mixedSelectionText }
    : { code: "several-text-files", severity: "block", text: severalTextText };
  return { kind: "invalid", issues: [selection, ...blocks] };
}

export function importBlocked(plan: ImportPlan): boolean {
  return plan.kind === "invalid" || plan.issues.some(issue => issue.severity === "block");
}

export function fileLabel(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  const more = names.length - 1;
  return `${names[0]} and ${more} more ${more === 1 ? "file" : "files"}`;
}

export function importErrorText(label: string, failure: unknown): string {
  if (failure instanceof TypeError && /encod|decod|utf-?8/i.test(failure.message)) return `${label}: This file is not UTF-8 text.`;
  const message = failure instanceof Error && failure.message ? failure.message : "The session operation failed.";
  const scale = /^Sample \d+: (?:throttle|brake) must use a 0 to 1 scale\.$/.test(message) ? " Values from 0 to 100 need conversion before import." : "";
  return `${label}: ${message}${scale}`;
}

export function readerErrorText(message: string): string {
  return fetchFailures.has(message) ? recorderNotRunning : message;
}

export function progressText(message: string): string {
  const indexing = /^Indexing part (\d+)\/(\d+)/.exec(message);
  if (indexing) return `Indexing part ${indexing[1]} of ${indexing[2]}`;
  const indexed = /^Indexed (.+) samples and (.+) lap segments\.$/.exec(message);
  return indexed ? `Indexed ${indexed[1]} rows and ${indexed[2]} lap segments.` : message;
}

export function progressValue(text: string): { value: number; max: number } | undefined {
  const match = /^Indexing part (\d+) of (\d+)/.exec(text);
  if (!match) return undefined;
  const value = Number(match[1]);
  const max = Number(match[2]);
  return max > 0 && value <= max ? { value, max } : undefined;
}

export function announceDue(lastAt: number, now: number): boolean {
  return now - lastAt >= progressAnnounceMs;
}

export function conflictText(name: string): string {
  return `A session with this ID exists: ${name}.`;
}

export type PartsChoice = "all" | "without-copies";

export interface PartsReview {
  title: string;
  note: string;
  blocked: boolean;
  copies: string[];
  parts: Array<{ name: string; size: string; copy: boolean }>;
  issues: Array<{ severity: ImportIssue["severity"]; text: string }>;
  actions: Array<{ choice: PartsChoice; label: string }>;
}

export const partsCopy = {
  title: "Parquet parts - one recording",
  note: "Order: by file name. RaceHub checks the recording ID and game in each part header when present. It cannot prove that every part is here.",
} as const;

export function partsReview(plan: ImportPlan): PartsReview | undefined {
  if (plan.kind !== "parquet-parts" || (plan.parts.length < 2 && !plan.issues.some(issue => issue.severity === "warn"))) return undefined;
  const copies = copyFileNames(plan.issues);
  const blocked = plan.issues.some(issue => issue.severity === "block");
  const total = plan.parts.length;
  const kept = total - copies.length;
  const all = { choice: "all" as const, label: copies.length ? `Import all ${formatCount(total)}` : `Import ${countWithNoun(total, "part")}` };
  const withoutCopies = { choice: "without-copies" as const, label: `Import ${countWithNoun(kept, "part")} without the ${copies.length === 1 ? "copy" : "copies"}` };
  return {
    title: partsCopy.title, note: partsCopy.note, blocked, copies,
    parts: plan.parts.map(part => ({ name: part.name, size: formatBytes(part.size), copy: copies.includes(part.name) })),
    issues: plan.issues.map(({ severity, text }) => ({ severity, text })),
    actions: blocked ? [] : copies.length && kept > 0 ? [withoutCopies, all] : [all],
  };
}
