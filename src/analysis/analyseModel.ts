import { formatCount, gameName } from "../app/format.ts";
import type { OpenEntry } from "../workspace/openSlot";
import type { AnalysisAxis } from "../components/Canvas/LineChartPanel/analysis";
import { axisDetails } from "./channelInfo.ts";
import type { Extent } from "./rangeClamp";
import { viewMenuCopy } from "./viewMenuCopy.ts";

export type MetaStorage = { kind: "chip"; storage: "browser-copy" | "recorder-reference" } | { kind: "text"; text: string };

export interface HeaderMeta {
  breadcrumb: string;
  sessionsId?: string;
  heading: string;
  game?: string;
  storage?: MetaStorage;
  rows?: string;
  lapSegments?: string;
  exportId?: string;
  canSaveComparison: boolean;
}

export interface SessionFacts {
  name?: string;
  trackName?: string;
  simulator?: "f1" | "iracing" | "rfactor2";
  rowCount?: number;
  lapSegments?: number;
  uniqueSessionId?: string;
}

export interface RecentEntry {
  id: string;
  name: string;
  trackName: string;
  simulator: "f1" | "iracing" | "rfactor2";
  createdAt: string;
}

export type PanelId = "delta" | "map";
export type PanelEntry<C> = { kind: "chart"; chart: C } | { kind: PanelId };

export const analyseCopy = {
  heading: "Analyse",
  noSession: "No session open.",
  noSessionDetail: "Open a session from the library to review its laps.",
  recent: "Recent sessions",
  noRecent: "No sessions in this browser's library yet.",
  openInAnalyse: "Open in Analyse",
  goToSessions: "Go to Sessions",
  goToLive: "Go to Live",
  opening: (name: string) => `Opening ${name}...`,
  openingUnnamed: "Opening the session...",
  readingLaps: "Reading selected laps...",
  noLap: "No lap selected. Choose a lap in the Laps panel.",
  chooseLap: "Choose a lap",
  trackNotRecorded: "Track not recorded",
  sessions: "Sessions",
  breadcrumb: "Breadcrumb",
  livePreview: "Live preview",
  unsavedComparison: "Unsaved comparison",
  meta: "Session details",
  saveComparison: "Save comparison",
  saving: "Saving...",
  saved: (name: string) => `Saved ${name}.`,
  previewBanner: (rows: string, native: boolean) => [`Live preview - not saved - latest ${rows} preview rows.`,
    native ? "Native preview is about 2 updates per second per driver and packet family." : "", "It is not the recording."]
    .filter(Boolean).join(" "),
  previewEnded: (rows: string) => `The live preview ended. It held the latest ${rows} preview rows only.`,
  openSaved: "Open the saved recording",
  returnTo: (name: string) => `Return to ${name}`,
  keepPreview: "Keep preview",
  comparisonBanner: (names: readonly string[]) => names.length === 2
    ? `Unsaved comparison of ${names[0]} and ${names[1]}. Save it to keep it.`
    : `Unsaved comparison: ${names.join(", ")}. Save it to keep it.`,
  heldComparison: (name: string) => `The unsaved comparison ${name} is still open in this tab. Save it to keep it.`,
  returnToComparison: "Return to the comparison",
  noCharts: "No chart in the workspace.",
  noChartsDetail: "Add a channel to start. Recordings are unchanged.",
  allHidden: "No chart in the workspace has values for these laps.",
  quickAdd: "Add a channel",
  addChart: "+ Add chart",
  addChartShort: "+ Chart",
  hiddenShow: "Show list",
  hiddenHide: "Hide list",
  hiddenRemove: "Remove",
  undo: "Undo",
  cursorMode: "Cursor mode",
  cursorModeHint: "When on, touch moves the cursor. When off, touch scrolls the page.",
  readingLibrary: "Reading the library...",
  rangeUnavailable: (word: string) => `No ${word} in the selected laps.`,
  status: "Analyse status",
} as const;

const plural = (count: number, word: string) => `${formatCount(count)} ${count === 1 ? word : `${word}s`}`;

function storageOf(entry: OpenEntry): MetaStorage {
  if (entry.kind === "library") return { kind: "chip", storage: entry.storage };
  if (entry.kind === "live-preview") return { kind: "text", text: analyseCopy.livePreview };
  return entry.saved ? { kind: "chip", storage: "browser-copy" } : { kind: "text", text: analyseCopy.unsavedComparison };
}

function exportIdOf(entry: OpenEntry, facts: SessionFacts): string | undefined {
  if (entry.kind === "live-preview") return facts.uniqueSessionId;
  return entry.id;
}

function finiteCount(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function rangeUnavailableText(extent: Extent | undefined, lapCount: number, axis: AnalysisAxis, reading = false): string | undefined {
  if (extent) return undefined;
  if (reading) return analyseCopy.readingLaps;
  return lapCount ? analyseCopy.rangeUnavailable(axisDetails(axis).word) : viewMenuCopy.noLaps;
}

export function headerMeta(entry: OpenEntry, facts: SessionFacts): HeaderMeta {
  const name = entry.kind === "live-preview" ? entry.name : entry.name || facts.name || "";
  const track = facts.trackName?.trim();
  const sessionsId = entry.kind === "library" || (entry.kind === "comparison" && entry.saved) ? entry.id : undefined;
  return {
    breadcrumb: name,
    ...(sessionsId ? { sessionsId } : {}),
    heading: track || analyseCopy.trackNotRecorded,
    ...(facts.simulator ? { game: gameName(facts.simulator) } : {}),
    storage: storageOf(entry),
    ...(finiteCount(facts.rowCount) ? { rows: plural(facts.rowCount, "row") } : {}),
    ...(finiteCount(facts.lapSegments) ? { lapSegments: plural(facts.lapSegments, "lap segment") } : {}),
    ...(exportIdOf(entry, facts) ? { exportId: exportIdOf(entry, facts) } : {}),
    canSaveComparison: entry.kind === "comparison" && !entry.saved,
  };
}

export function recentSessions<T extends RecentEntry>(entries: readonly T[], lastOpenedId: string | undefined, limit = 5): T[] {
  const sorted = [...entries].sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
  const last = sorted.findIndex(entry => entry.id === lastOpenedId);
  if (last > 0) sorted.unshift(...sorted.splice(last, 1));
  return sorted.slice(0, limit);
}

export function comparisonNames(sourceIds: readonly string[], entries: readonly { id: string; name: string }[]): string[] | undefined {
  const names = sourceIds.map(id => entries.find(entry => entry.id === id)?.name);
  return names.length >= 2 && names.every((name): name is string => typeof name === "string") ? names : undefined;
}

export function panelOrder<C extends { id: string }>(charts: readonly C[], shown: { delta: boolean; map: boolean }, focus?: string,
  panelFocus: Record<PanelId, string> = { delta: "panel:delta", map: "panel:map" }): PanelEntry<C>[] {
  const [first, ...rest] = charts;
  const all: PanelEntry<C>[] = [
    ...(first ? [{ kind: "chart" as const, chart: first }] : []),
    ...(shown.delta ? [{ kind: "delta" as const }] : []),
    ...rest.map(chart => ({ kind: "chart" as const, chart })),
    ...(shown.map ? [{ kind: "map" as const }] : []),
  ];
  if (!focus) return all;
  const focused = all.filter(panel => panel.kind === "chart" ? panel.chart.id === focus : panelFocus[panel.kind] === focus);
  return focused.length ? focused : all;
}

export function sentence(text: string): string {
  const trimmed = text.trim();
  return !trimmed || /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}
