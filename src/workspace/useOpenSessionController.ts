import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useDispatch as useReduxDispatch } from "react-redux";
import { useHistory } from "react-router-dom";
import { parseRoute, routePath } from "../app/routes";
import { useAppRoute } from "../app/useAppRoute";
import { useLatest } from "../components/ui/useLatest";
import { readerErrorText } from "../library/importChecks";
import { markSaved, refreshLibrary } from "../library/libraryStore";
import { useDispatch, useStore } from "../modules/context";
import { loadRaceFile, resetRaceFile } from "../modules/race/actions";
import { getPreviewRows } from "../recorder/recorderStore";
import { useRecorderSnapshot } from "../recorder/useRecorder";
import { browserOnly } from "../runtime";
import type { TelemetryRow } from "../telemetry/data";
import type { ParquetRecording } from "../telemetry/parquet";
import {
  emptySlot, entryRoute, isUnsavedComparison, openEntryId, openSlotCopy, openSlotReducer, returnTarget, routeAction, unsavedComparison,
} from "./openSlot";
import type { OpenSlotState } from "./openSlot";
import {
  clearWorkspace, combineWith, currentSelection, readLastOpened, readLibraryEntry, saveDocument, selectSession, showLivePreview,
  showSession, writeLastOpened,
} from "./openService";
import type { WorkspaceTarget } from "./openService";
import type { OpenSessionApi } from "./useOpenSession";

type ReadStatus = OpenSessionApi["readStatus"];
type BuildLivePreview = typeof import("../recorder/livePreview")["buildLivePreview"];
interface PreviewDocument { documentId: string; createdAt: string }

export interface OpenSessionController {
  api: OpenSessionApi;
  parquet?: ParquetRecording;
  loadRows(rows: TelemetryRow[]): void;
  setReadStatus(status: ReadStatus): void;
}

const idleRead: ReadStatus = { progress: "", error: "" };
const previewIntervalMs = 500;

function openParquet(state: OpenSlotState): ParquetRecording | undefined {
  return state.status === "open" && state.entry.kind === "library" ? state.entry.parquet : undefined;
}

function openPreview(state: OpenSlotState): boolean {
  return state.status === "open" && state.entry.kind === "live-preview" && !state.entry.ended;
}

function errorMessage(failure: unknown, fallback: string): string {
  return failure instanceof Error && failure.message ? failure.message : fallback;
}

export function useOpenSessionController(): OpenSessionController {
  const [state, dispatchSlot] = useReducer(openSlotReducer, emptySlot);
  const [readStatus, setReadStatusValue] = useState(idleRead);
  const { store } = useStore();
  const { dispatch } = useDispatch();
  const reduxDispatch = useReduxDispatch();
  const route = useAppRoute();
  const history = useHistory();
  const recorder = useRecorderSnapshot();
  const stateRef = useLatest(state);
  const storeRef = useLatest(store);
  const recorderRef = useLatest(recorder);
  const openToken = useRef(0);
  const previewDocument = useRef<PreviewDocument>();
  const previewBuilder = useRef<BuildLivePreview>();
  const lastPreview = useRef(0);
  const seen = useRef({ preview: false, comparison: false });

  const loadRows = useCallback((rows: TelemetryRow[]) => { reduxDispatch(loadRaceFile(rows)); }, [reduxDispatch]);
  const target = useMemo<WorkspaceTarget>(() => ({
    loadRows, resetRows: () => { reduxDispatch(resetRaceFile()); }, dispatch,
  }), [loadRows, reduxDispatch, dispatch]);

  const setReadStatus = useCallback((value: ReadStatus) => {
    const next = { progress: value.progress, error: value.error && readerErrorText(value.error) };
    setReadStatusValue(previous => previous.progress === next.progress && previous.error === next.error ? previous : next);
  }, []);

  const currentPath = useCallback(() => {
    const here = parseRoute(history.location.pathname, history.location.search);
    return here && routePath(here);
  }, [history]);

  const navigate = useCallback((path: string, mode: "push" | "replace") => {
    if (currentPath() === path) return;
    if (mode === "push") history.push(path);
    else history.replace(path);
  }, [history, currentPath]);

  const openById = useCallback(async (id: string) => {
    const token = ++openToken.current;
    dispatchSlot({ type: "open-start", id });
    try {
      const entry = await readLibraryEntry(id);
      if (token !== openToken.current) return;
      if (!entry) {
        clearWorkspace(target);
        dispatchSlot({ type: "open-missing", id });
        return;
      }
      showSession(entry.local, target);
      dispatchSlot({ type: "open-done", entry });
      writeLastOpened(id);
    } catch (failure) {
      if (token !== openToken.current) return;
      clearWorkspace(target);
      dispatchSlot({ type: "open-failed", id, message: readerErrorText(errorMessage(failure, "Could not open this session.")) });
    }
  }, [target]);

  const restorePrevious = useCallback(() => {
    const previous = returnTarget(stateRef.current);
    if (!previous || previous.kind === "live-preview") return;
    openToken.current++;
    showSession(previous.local, target);
    dispatchSlot({ type: "return" });
  }, [stateRef, target]);

  const markGone = useCallback((what: "preview" | "comparison", inPage: boolean) => {
    openToken.current++;
    clearWorkspace(target);
    dispatchSlot(inPage ? { type: "reload-gone", what, inPage } : { type: "reload-gone", what });
  }, [target]);

  const parquet = openParquet(state);
  useEffect(() => {
    if (!parquet) setReadStatusValue(idleRead);
  }, [parquet]);

  const refreshPreview = useCallback(() => {
    const document = previewDocument.current;
    const build = previewBuilder.current;
    const status = recorderRef.current.status;
    if (!document || !build || !status || !openPreview(stateRef.current)) return;
    lastPreview.current = Date.now();
    const local = build([...getPreviewRows()], status, document.documentId, document.createdAt);
    if (local) showLivePreview(local, target);
  }, [stateRef, recorderRef, target]);

  const onAnalyse = route?.name === "analyse";
  useEffect(() => {
    if (state.status !== "open" || state.entry.kind !== "live-preview" || state.entry.ended) return undefined;
    const status = recorder.status;
    const { recordingId } = state.entry;
    if (!status?.recording || (recordingId && status.recordingId && status.recordingId !== recordingId)) {
      dispatchSlot({ type: "preview-ended" });
      return undefined;
    }
    if (!onAnalyse) return undefined;
    const timer = window.setTimeout(refreshPreview, Math.max(0, lastPreview.current + previewIntervalMs - Date.now()));
    return () => window.clearTimeout(timer);
  }, [recorder, state, refreshPreview, onAnalyse]);

  const openInAnalyse = useCallback((id: string) => {
    const current = stateRef.current;
    if ((current.status === "missing" || current.status === "error") && current.id === id) dispatchSlot({ type: "close" });
    navigate(routePath({ name: "analyse", sessionId: id }), "push");
  }, [stateRef, navigate]);

  const openComparison = useCallback(async (withId: string) => {
    const current = stateRef.current;
    if (current.status !== "open" || current.entry.kind === "live-preview") throw new Error(openSlotCopy.notOpen);
    if (current.entry.kind === "library" && current.entry.format === "parquet") throw new Error(openSlotCopy.parquetComparison);
    const entry = await combineWith(current.entry.local.document, withId);
    openToken.current++;
    showSession(entry.local, target);
    dispatchSlot({ type: "comparison-open", entry });
    seen.current.comparison = true;
    navigate(routePath({ name: "analyse", comparison: "unsaved" }), "push");
  }, [stateRef, navigate, target]);

  const saveComparison = useCallback(async () => {
    const current = stateRef.current;
    const comparison = current.status === "open" ? unsavedComparison(current) : undefined;
    if (!comparison) throw new Error(openSlotCopy.nothingToSave);
    const { id, local } = comparison;
    await saveDocument(local.document);
    dispatchSlot({ type: "comparison-saved", id });
    if (current.status === "open" && current.entry === comparison) writeLastOpened(id);
    markSaved(id);
    await refreshLibrary();
  }, [stateRef]);

  const discardComparison = useCallback(() => {
    const current = stateRef.current;
    if (current.status === "open" && isUnsavedComparison(current.entry)) {
      openToken.current++;
      clearWorkspace(target);
    }
    dispatchSlot({ type: "comparison-discarded" });
  }, [stateRef, target]);

  const openLivePreview = useCallback(async (): Promise<boolean> => {
    if (browserOnly) return false;
    const status = recorderRef.current.status;
    if (!status?.simulator) return false;
    const { buildLivePreview } = await import("../recorder/livePreview");
    previewBuilder.current = buildLivePreview;
    const document = openPreview(stateRef.current) && previewDocument.current
      ? previewDocument.current : { documentId: `live-${Date.now()}`, createdAt: new Date().toISOString() };
    const local = buildLivePreview([...getPreviewRows()], status, document.documentId, document.createdAt);
    if (!local) return false;
    openToken.current++;
    previewDocument.current = document;
    lastPreview.current = Date.now();
    showLivePreview(local, target);
    dispatchSlot({ type: "preview-open", entry: { kind: "live-preview", name: local.document.name, recordingId: status.recordingId ?? null, ended: !status.recording } });
    seen.current.preview = true;
    navigate(routePath({ name: "analyse", preview: "live" }), "push");
    return true;
  }, [stateRef, recorderRef, navigate, target]);

  useEffect(() => {
    const action = routeAction(route, state);
    if (action.kind === "open") void openById(action.id);
    else if (action.kind === "return") restorePrevious();
    else if (action.kind === "redirect") history.replace(action.path);
    else if (action.kind === "close") dispatchSlot({ type: "close" });
    else if (action.kind === "gone" && action.what === "preview" && seen.current.preview) {
      void openLivePreview().then(opened => { if (!opened) markGone("preview", true); }, () => markGone("preview", true));
    } else if (action.kind === "gone") markGone(action.what, seen.current[action.what]);
  }, [route, state, openById, restorePrevious, history, markGone, openLivePreview]);

  const returnToPrevious = useCallback(() => {
    const current = stateRef.current;
    if (current.status !== "open" || !current.returnTo) return;
    const path = routePath(entryRoute(current.returnTo));
    if (currentPath() === path) restorePrevious();
    else navigate(path, "replace");
  }, [stateRef, currentPath, navigate, restorePrevious]);

  const close = useCallback(() => {
    openToken.current++;
    clearWorkspace(target);
    dispatchSlot({ type: "close" });
  }, [target]);

  const closeEntry = useCallback((id: string) => {
    const current = stateRef.current;
    const next = openSlotReducer(current, { type: "removed", id });
    if (next === current) return;
    if (next.status !== "open" || current.status !== "open" || next.entry !== current.entry) {
      openToken.current++;
      if (next.status === "open" && next.entry.kind !== "live-preview") showSession(next.entry.local, target);
      else clearWorkspace(target);
    }
    dispatchSlot({ type: "removed", id });
  }, [stateRef, target]);

  const refreshIfOpen = useCallback(async (id: string) => {
    const current = stateRef.current;
    if (current.status !== "open" || ![current.entry, current.returnTo].some(entry => entry && openEntryId(entry) === id)) return;
    const entry = await readLibraryEntry(id);
    const latest = stateRef.current;
    if (!entry || latest.status !== "open") return;
    dispatchSlot({ type: "renamed", id, name: entry.name });
    if (openEntryId(latest.entry) === id) selectSession(entry.local, currentSelection(storeRef.current), target);
  }, [stateRef, storeRef, target]);

  const selectedLapIds = useMemo(() => Object.keys(store.selectedLaps), [store.selectedLaps]);
  const api = useMemo<OpenSessionApi>(() => ({
    state, readStatus, selectedLapIds, openInAnalyse, openComparison, saveComparison, discardComparison, openLivePreview,
    returnToPrevious, close, closeEntry, refreshIfOpen, lastOpenedId: readLastOpened,
  }), [state, readStatus, selectedLapIds, openInAnalyse, openComparison, saveComparison, discardComparison, openLivePreview, returnToPrevious,
    close, closeEntry, refreshIfOpen]);

  return { api, parquet, loadRows, setReadStatus };
}
