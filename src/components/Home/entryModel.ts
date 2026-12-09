import { countWithNoun, gameName } from "../../app/format.ts";
import { routePath } from "../../app/routes.ts";
import { checkCopy, receiverChecks, simulators } from "../../recorder/receiverChecks.ts";
import type { CheckId, CheckResult } from "../../recorder/receiverChecks";
import { stripContent } from "../../recorder/recorderSummary.ts";
import type { RecorderSummary } from "../../recorder/recorderSummary";
import type { RecorderSnapshot, Simulator } from "../../recorder/types";
import type { LibraryEntry } from "../../library/libraryStore";
import type { StorageKind } from "../../workspace/openSlot";
import { sourceCodeUrl } from "../../runtime.ts";

export type EntryCardId = "record" | "analyse";

export const entryCopy = {
  heading: "Start",
  recordTitle: "Record from a game",
  recordLead: "F1, iRacing and rFactor 2 over UDP.",
  analyseTitle: "Analyse a file",
  analyseLead: "RaceHub JSON, NDJSON, CSV, gzip of these, Parquet. Files stay in this browser.",
  partsHint: "For Parquet, select every part of one recording together.",
  notRecording: "Not recording.",
  goToLive: "Go to Live",
  goToSessions: "Go to Sessions",
  openInAnalyse: "Open in Analyse",
  retry: checkCopy.retry,
  pagesRecord: checkCopy.pages,
  setUp: "How to set it up",
  fileFormats: "File formats",
  replace: "Replace",
  keepBoth: "Keep both",
  footerScope: "RaceHub is open source. Its own contributions are dedicated under CC0 1.0.",
  footerLabel: "Project information",
} as const;

export const importAccept = ".json,.ndjson,.jsonl,.csv,.pq,.parquet,.gz,.rhc";

const recordChecks: readonly CheckId[] = ["reachable", "port", "packets"];

export function entryCardOrder(pagesBuild: boolean): readonly EntryCardId[] {
  return pagesBuild ? ["analyse", "record"] : ["record", "analyse"];
}

export function receiverGame(snapshot: RecorderSnapshot): Simulator {
  const status = snapshot.status;
  if (status?.recording && status.simulator) return status.simulator;
  let latest: { simulator: Simulator; at: number } | undefined;
  for (const simulator of simulators) {
    const traffic = snapshot.packetsBySimulator[simulator];
    const at = traffic?.changedAt;
    if (!traffic?.count || at === undefined || !Number.isFinite(at)) continue;
    if (!latest || at > latest.at) latest = { simulator, at };
  }
  return latest?.simulator ?? snapshot.lastCapture?.simulator ?? simulators[0];
}

export type RecordCardView =
  | { kind: "pages"; text: string }
  | { kind: "checking"; check: CheckResult }
  | { kind: "unreachable"; check: CheckResult }
  | { kind: "unreachable-recording"; text: string }
  | { kind: "recording"; text: string; pending?: string }
  | { kind: "idle"; receiver: string; checks: CheckResult[]; text: string };

export function recordingText(summary: Pick<RecorderSummary, "name" | "rows">): string {
  const lead = summary.name ? `Recording ${summary.name}` : "Recording";
  return summary.rows === undefined ? lead : `${lead} - ${countWithNoun(summary.rows, "row")}`;
}

function idleText(pending: RecorderSummary["pending"]): string {
  if (pending === "start") return checkCopy.starting;
  if (pending === "stop") return checkCopy.saving;
  return entryCopy.notRecording;
}

export function recordCardView(snapshot: RecorderSnapshot, summary: RecorderSummary, now: number): RecordCardView {
  if (snapshot.mode === "pages") return { kind: "pages", text: checkCopy.pages };
  if (summary.recording) {
    return { kind: "recording", text: recordingText(summary), ...(summary.pending === "stop" ? { pending: checkCopy.saving } : {}) };
  }
  if (summary.unreachableWhileRecording) {
    const content = stripContent(summary, now);
    return { kind: "unreachable-recording", text: content?.kind === "unreachable" ? content.text : checkCopy.notReachable };
  }
  const game = receiverGame(snapshot);
  const checks = receiverChecks(snapshot, game, now);
  const reachable = checks.find(check => check.id === "reachable");
  if (!reachable || reachable.state === "unknown") {
    return { kind: "checking", check: reachable ?? { id: "reachable", state: "unknown", text: checkCopy.checking, proof: [] } };
  }
  if (reachable.state !== "ok") return { kind: "unreachable", check: reachable };
  return {
    kind: "idle", receiver: `${gameName(game)} receiver`, text: idleText(summary.pending),
    checks: recordChecks.map(id => checks.find(check => check.id === id)).filter((check): check is CheckResult => check !== undefined),
  };
}

export type ContinueLine = { kind: "continue"; id: string; text: string };

export interface ContinueInput {
  recorder?: Pick<RecorderSummary, "recording">;
  lastOpenedId?: string;
  catalogue: { status: "loading" | "ready" | "error"; entries: ReadonlyArray<Pick<LibraryEntry, "id" | "name" | "trackName">> };
}

export function sessionLabel(entry: Pick<LibraryEntry, "name" | "trackName">): string {
  const track = entry.trackName.trim();
  return track ? `${entry.name} - ${track}` : entry.name;
}

export function continueLine({ recorder, lastOpenedId, catalogue }: ContinueInput): ContinueLine | undefined {
  if (recorder?.recording || catalogue.status !== "ready" || !lastOpenedId) return undefined;
  const entry = catalogue.entries.find(item => item.id === lastOpenedId);
  return entry ? { kind: "continue", id: entry.id, text: `Continue: ${sessionLabel(entry)}` } : undefined;
}

export type LibraryLine = { kind: "count"; text: string } | { kind: "error"; text: string };

export function libraryLine(catalogue: { status: "loading" | "ready" | "error"; entries: readonly unknown[]; error?: string }): LibraryLine | undefined {
  if (catalogue.status === "error") return { kind: "error", text: catalogue.error || "Cannot read the local session library." };
  const count = catalogue.entries.length;
  if (catalogue.status !== "ready" || !count) return undefined;
  return { kind: "count", text: `Library: ${countWithNoun(count, "session")} in this browser` };
}

const storageNames: Record<StorageKind, string> = { "browser-copy": "browser copy", "recorder-reference": "recorder reference" };

export function replacedText(storage?: StorageKind): string {
  return `This recording was already in the library. RaceHub replaced it with the files you chose.${storage ? ` It is now a ${storageNames[storage]}.` : ""}`;
}

export function lateCancelText(name: string): string {
  return `The import finished before Cancel. ${name} is in the library.`;
}

export function inLibraryText(name: string): string {
  return `${name} is in the library.`;
}

export function importStartText(label: string): string {
  return `Reading ${label}`;
}

export interface FooterLink { label: string; href: string; internal: boolean }

export const footerRepoFiles = {
  Licence: "LICENSING.md",
  Notices: "THIRD-PARTY-NOTICES.txt",
  Docs: "docs/wiki/Home.md",
  Contribute: "CONTRIBUTING.md",
  Security: "SECURITY.md",
} as const;

const repoFileBase = sourceCodeUrl.replace("/tree/", "/blob/");

function repoFileLink(path: string): string {
  return `${repoFileBase}/${encodeURI(path)}`;
}

export const footerLinks: readonly FooterLink[] = [
  { label: "Source", href: sourceCodeUrl, internal: false },
  ...Object.entries(footerRepoFiles).map(([label, path]): FooterLink => ({ label, href: repoFileLink(path), internal: false })),
  { label: "About", href: routePath({ name: "help", topic: "about" }), internal: true },
];
