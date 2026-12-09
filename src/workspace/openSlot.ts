import { routePath } from "../app/routes.ts";
import type { AppRoute } from "../app/routes";
import type { LocalSession } from "../telemetry/data";
import type { ParquetRecording } from "../telemetry/parquet";

export type StorageKind = "browser-copy" | "recorder-reference";
export type OpenEntry =
  | { kind: "library"; id: string; name: string; format: "json" | "parquet"; storage: StorageKind; local: LocalSession; parquet?: ParquetRecording }
  | { kind: "comparison"; id: string; name: string; saved: boolean; sourceIds: string[]; local: LocalSession }
  | { kind: "live-preview"; name: string; recordingId: string | null; ended: boolean };
export type OpenSlotState =
  | { status: "empty" } | { status: "opening"; id: string; returnTo?: OpenEntry }
  | { status: "open"; entry: OpenEntry; returnTo?: OpenEntry }
  | { status: "missing"; id: string; returnTo?: OpenEntry }
  | { status: "preview-gone"; inPage?: true; returnTo?: OpenEntry } | { status: "comparison-gone"; inPage?: true; returnTo?: OpenEntry }
  | { status: "error"; id: string; message: string; returnTo?: OpenEntry };
export type OpenSlotAction =
  | { type: "open-start"; id: string } | { type: "open-done"; entry: OpenEntry }
  | { type: "open-missing"; id: string } | { type: "open-failed"; id: string; message: string }
  | { type: "preview-open"; entry: Extract<OpenEntry, { kind: "live-preview" }> } | { type: "preview-ended" }
  | { type: "comparison-open"; entry: Extract<OpenEntry, { kind: "comparison" }> } | { type: "comparison-saved"; id: string }
  | { type: "comparison-discarded" }
  | { type: "reload-gone"; what: "preview" | "comparison"; inPage?: true }
  | { type: "return" } | { type: "close" } | { type: "removed"; id: string } | { type: "renamed"; id: string; name: string };
export type ReplaceWarning = { kind: "none" } | { kind: "unsaved-comparison"; name: string } | { kind: "replace-open"; name: string };
export type RouteAction =
  | { kind: "none" } | { kind: "open"; id: string } | { kind: "redirect"; path: string }
  | { kind: "return" } | { kind: "gone"; what: "preview" | "comparison" } | { kind: "close" };

type ComparisonEntry = Extract<OpenEntry, { kind: "comparison" }>;
type AnalyseRoute = Extract<AppRoute, { name: "analyse" }>;

export const emptySlot: OpenSlotState = { status: "empty" };

export const openSlotCopy = {
  missing: "This session is no longer in this browser's library.",
  previewGone: "The live preview ended when the tab closed.",
  comparisonGone: "The unsaved comparison ended when the tab closed.",
  previewClosed: "The live preview is no longer open.",
  comparisonClosed: "The unsaved comparison is no longer open.",
  nothingToSave: "There is no unsaved comparison to save.",
  notOpen: "Open a session in Analyse first.",
  parquetComparison: "Comparison across recordings is not available for Parquet recordings. Compare laps inside this recording in Analyse.",
  comparisonLimit: "The combined recordings exceed 500,000 rows. Compare fewer laps.",
} as const;

const none: { kind: "none" } = { kind: "none" };

function openState(entry: OpenEntry, returnTo?: OpenEntry): OpenSlotState {
  return returnTo ? { status: "open", entry, returnTo } : { status: "open", entry };
}

function entryKey(entry: OpenEntry): string | undefined {
  return entry.kind === "live-preview" ? undefined : entry.id;
}

export function openEntryId(entry: OpenEntry): string | undefined {
  if (entry.kind === "library") return entry.id;
  return entry.kind === "comparison" && entry.saved ? entry.id : undefined;
}

export function isUnsavedComparison(entry: OpenEntry | undefined): entry is ComparisonEntry {
  return entry?.kind === "comparison" && !entry.saved;
}

export function returnTarget(state: OpenSlotState): OpenEntry | undefined {
  return "returnTo" in state ? state.returnTo : undefined;
}

export function unsavedComparison(state: OpenSlotState): ComparisonEntry | undefined {
  return [state.status === "open" ? state.entry : undefined, returnTarget(state)].find(isUnsavedComparison);
}

function held(state: OpenSlotState): { returnTo?: ComparisonEntry } {
  const comparison = unsavedComparison(state);
  return comparison ? { returnTo: comparison } : {};
}

function saveEntry(entry: OpenEntry, id: string): OpenEntry {
  return isUnsavedComparison(entry) && entry.id === id ? { ...entry, saved: true } : entry;
}

function renameEntry(entry: OpenEntry, id: string, name: string): OpenEntry {
  if (entry.kind === "live-preview" || entry.id !== id) return entry;
  const local = { ...entry.local, document: { ...entry.local.document, name }, session: { ...entry.local.session, name } };
  return { ...entry, name, local };
}

function removedState(state: OpenSlotState, id: string): OpenSlotState {
  const comparison = unsavedComparison(state);
  if (state.status === "open") {
    if (entryKey(state.entry) === id) return comparison && comparison !== state.entry ? openState(comparison) : emptySlot;
    return state.returnTo && !isUnsavedComparison(state.returnTo) && entryKey(state.returnTo) === id ? openState(state.entry) : state;
  }
  if ((state.status !== "opening" && state.status !== "missing" && state.status !== "error") || state.id !== id) return state;
  return comparison ? openState(comparison) : emptySlot;
}

function pending(state: OpenSlotState, id: string): boolean {
  return state.status === "opening" && state.id === id;
}

export function openSlotReducer(state: OpenSlotState, action: OpenSlotAction): OpenSlotState {
  switch (action.type) {
    case "open-start":
      return { status: "opening", id: action.id, ...held(state) };
    case "open-done": {
      const key = entryKey(action.entry);
      if (key !== undefined && state.status === "opening" && state.id === key) return openState(action.entry, state.returnTo);
      if (key !== undefined && state.status === "open" && entryKey(state.entry) === key) return openState(action.entry, state.returnTo);
      return state;
    }
    case "open-missing":
      return pending(state, action.id) ? { status: "missing", id: action.id, ...held(state) } : state;
    case "open-failed":
      return pending(state, action.id) ? { status: "error", id: action.id, message: action.message, ...held(state) } : state;
    case "preview-open": {
      const comparison = unsavedComparison(state);
      if (state.status !== "open") return openState(action.entry, comparison);
      return openState(action.entry, comparison ?? (state.entry.kind === "live-preview" ? state.returnTo : state.entry));
    }
    case "preview-ended":
      return state.status === "open" && state.entry.kind === "live-preview" && !state.entry.ended
        ? openState({ ...state.entry, ended: true }, state.returnTo) : state;
    case "comparison-open":
      return openState(action.entry);
    case "comparison-saved": {
      if (state.status !== "open") return state;
      const entry = saveEntry(state.entry, action.id);
      const returnTo = state.returnTo && saveEntry(state.returnTo, action.id);
      return entry === state.entry && returnTo === state.returnTo ? state : openState(entry, returnTo);
    }
    case "comparison-discarded":
      if (state.status !== "open") return state;
      if (isUnsavedComparison(state.entry)) return emptySlot;
      return isUnsavedComparison(state.returnTo) ? openState(state.entry) : state;
    case "reload-gone": {
      const gone = { ...(action.inPage ? { inPage: true as const } : {}), ...held(state) };
      return action.what === "preview" ? { status: "preview-gone", ...gone } : { status: "comparison-gone", ...gone };
    }
    case "return": {
      const previous = returnTarget(state);
      return previous ? openState(previous) : state;
    }
    case "close":
      return emptySlot;
    case "removed":
      return removedState(state, action.id);
    case "renamed":
      return state.status === "open"
        ? openState(renameEntry(state.entry, action.id, action.name), state.returnTo && renameEntry(state.returnTo, action.id, action.name))
        : state;
  }
}

export function replaceWarning(state: OpenSlotState, intent: "open-library" | "open-preview" | "open-comparison"): ReplaceWarning {
  if (state.status !== "open") return none;
  const unsaved = unsavedComparison(state);
  const behind = unsaved && unsaved !== state.entry && state.entry.kind !== "live-preview" ? unsaved : undefined;
  const warning = intent === "open-library" ? unsaved : behind;
  if (warning) return { kind: "unsaved-comparison", name: warning.name };
  return intent === "open-preview" && state.entry.kind !== "live-preview" ? { kind: "replace-open", name: state.entry.name } : none;
}

export function entryRoute(entry: OpenEntry): AnalyseRoute {
  if (entry.kind === "live-preview") return { name: "analyse", preview: "live" };
  if (isUnsavedComparison(entry)) return { name: "analyse", comparison: "unsaved" };
  return { name: "analyse", sessionId: entry.id };
}

function redirect(entry: OpenEntry): RouteAction {
  return { kind: "redirect", path: routePath(entryRoute(entry)) };
}

function returnsTo(state: OpenSlotState, route: AnalyseRoute): boolean {
  const previous = returnTarget(state);
  if (!previous || route.preview !== undefined) return false;
  const back = entryRoute(previous);
  return back.sessionId === route.sessionId && back.comparison === route.comparison;
}

export function routeAction(route: AppRoute | undefined, state: OpenSlotState): RouteAction {
  if (route?.name !== "analyse") return none;
  if (returnsTo(state, route)) return { kind: "return" };
  if (route.sessionId !== undefined) {
    if (state.status === "open" && openEntryId(state.entry) === route.sessionId) return none;
    if ((state.status === "opening" || state.status === "missing" || state.status === "error") && state.id === route.sessionId) return none;
    return { kind: "open", id: route.sessionId };
  }
  if (route.preview === "live") {
    if (state.status === "preview-gone" || state.status === "open" && state.entry.kind === "live-preview") return none;
    return { kind: "gone", what: "preview" };
  }
  if (route.comparison === "unsaved") {
    if (state.status === "comparison-gone") return none;
    if (state.status === "open" && state.entry.kind === "comparison") return state.entry.saved ? redirect(state.entry) : none;
    return { kind: "gone", what: "comparison" };
  }
  if (state.status === "open") return redirect(state.entry);
  if (state.status === "opening") return { kind: "redirect", path: routePath({ name: "analyse", sessionId: state.id }) };
  const previous = returnTarget(state);
  if (previous) return redirect(previous);
  return state.status === "empty" ? none : { kind: "close" };
}

export function openSlotStatusText(state: OpenSlotState): string | undefined {
  if (state.status === "missing") return openSlotCopy.missing;
  if (state.status === "preview-gone") return state.inPage ? openSlotCopy.previewClosed : openSlotCopy.previewGone;
  if (state.status === "comparison-gone") return state.inPage ? openSlotCopy.comparisonClosed : openSlotCopy.comparisonGone;
  if (state.status === "error") return state.message;
  return undefined;
}

export function comparisonErrorText(message: string): string {
  return /^The recording has more than 500,000 samples\./.test(message) ? openSlotCopy.comparisonLimit : message;
}
