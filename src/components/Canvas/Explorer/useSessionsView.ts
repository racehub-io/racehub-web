import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useHistory } from "react-router-dom";
import { announce } from "../../../app/announce";
import { routePath } from "../../../app/routes";
import { useAppRoute } from "../../../app/useAppRoute";
import { uiCopy } from "../../ui/copy";
import type { SelectOption } from "../../ui/Field";
import {
  announceDue, conflictText, fileLabel, importErrorText, partsReview, planImport, progressValue, readerErrorText,
} from "../../../library/importChecks";
import type { ImportPlan, PartsChoice, PartsReview } from "../../../library/importChecks";
import { importFiles, selectedFile } from "../../../library/importService";
import { librarySnapshot } from "../../../library/libraryStore";
import { removeFromLibrary, useLibraryCatalogue } from "../../../library/useLibraryCatalogue";
import type { LibraryEntry } from "../../../library/useLibraryCatalogue";
import { checkPartsAvailable } from "../../../recorder/recorderApi";
import { getRecorderSnapshot, subscribeRecorder } from "../../../recorder/recorderStore";
import type { RecorderSessionSummary } from "../../../recorder/types";
import { useRecorderActions, useRecorderSummary } from "../../../recorder/useRecorder";
import { browserOnly } from "../../../runtime";
import type { Simulator } from "../../../telemetry/data";
import type { ParquetRecording } from "../../../telemetry/parquet";
import { openSlotCopy, replaceWarning } from "../../../workspace/openSlot";
import { useOpenSession } from "../../../workspace/useOpenSession";
import type { OpenSessionApi } from "../../../workspace/useOpenSession";
import {
  combinedOrigin, comparableEntry, compareCopy, compareEligibility, comparisonSources, rowSources, savedComparisonOrigin,
} from "./compareEligibility";
import type { CandidateSources, CompareEligibility } from "./compareEligibility";
import {
  addAllResultText, addedText, addFailedText, blockedText, contentsLines, detailText, failureReason, gameNoteText, importDoneText,
  jsonDrivers, partRows, partsCheckText, partsNote, recorderListErrorText, recorderOnlyHeading, recorderOnlyRow, recordingNowText,
  removeConfirmText, removedText, renamedText, renameProblem, sessionRow, sessionsCopy,
} from "./sessionCopy";
import type {
  DriverFact, EntryOrigin, ImportedOutcome, PartRow, PartsCheck, RecorderOnlyRow, SessionDetailText, SessionRowView,
} from "./sessionCopy";
import {
  countText, defaultFilters, filterSessions, focusAfterRemove, gameOptions, isFiltered, noMatchText, parseGameFilter, parseSimulator,
  parseSort, parseStorageFilter, recorderOnlySessions, sortOptions, storageOptions,
} from "./sessionFilters";
import type { SessionFilters } from "./sessionFilters";

export type SessionsNotice = { tone: "info" | "error"; text: string };
export type SessionsFocusTarget = { target: "open" | "rename" | "row"; id: string } | { target: "import" };
export type SessionsFocus = SessionsFocusTarget & { key: number };
export type ConflictDecision = "replace" | "keep-both" | "cancel";

export interface LibraryView { status: "loading" | "ready" | "error"; error?: string; total: number; empty: boolean; retry(): void }
export interface FilterView {
  value: SessionFilters; active: boolean; countText: string; noMatchText?: string;
  gameOptions: readonly SelectOption[]; storageOptions: readonly SelectOption[]; sortOptions: readonly SelectOption[];
  setQuery(query: string): void; setGame(value: string): void; setStorage(value: string): void; setSort(value: string): void;
  clearSearch(): void; clearFilters(): void;
}
export interface OpenView { pendingId?: string; request(id: string): void; confirm(): void; cancel(): void }
export interface CompareView {
  eligibility: CompareEligibility; label: string; busy: boolean; error?: string; pending: boolean;
  run(): void; confirm(): void; cancel(): void;
}
export interface DetailView {
  id: string; status: "loading" | "unavailable" | "missing" | "ready"; entry?: LibraryEntry; text?: SessionDetailText;
  contents: { status: "loading" | "ready" | "error"; lines: string[]; error?: string };
  parts?: { note: string; rows: PartRow[] };
  files?: { check: PartsCheck; text?: string; recheck(): void };
  compare?: CompareView;
}
export interface ImportView {
  open: boolean; stage: "idle" | "checking" | "review" | "importing"; busy: boolean; progress?: string; progressPart?: { value: number; max: number };
  multipart?: PartsReview; conflict?: { text: string; resolve(decision: ConflictDecision): void };
  error?: string; info?: string; simulator: string; simulatorOptions: readonly SelectOption[];
  openDialog(): void; close(): void; choose(files: File[]): void; setSimulator(value: string): void;
  confirmParts(choice: PartsChoice): void; cancel(): void;
}
export interface RecorderOnlyView {
  status: "loading" | "ready" | "error"; heading: string; rows: RecorderOnlyRow[]; error?: string; emptyText?: string;
  addingId?: string; addingAll: boolean; result?: SessionsNotice;
  add(id: string): void; addAll(): void; refresh(): void;
}
export interface RenameView {
  id?: string; value: string; error?: string; busy: boolean; maxLength: number;
  start(id: string): void; setValue(value: string): void; save(): void; cancel(): void;
}
export interface RemoveView { id?: string; message?: string; busy: boolean; error?: string; start(id: string): void; confirm(): void; cancel(): void }
export interface RecordingNowView { text: string; actionLabel: string; livePath: string }
export interface SessionsView {
  mode: "local" | "pages";
  library: LibraryView; filters: FilterView; rows: SessionRowView[];
  selectedId?: string; select(id: string): void; closeDetail(): void; detail?: DetailView;
  open: OpenView; importer: ImportView; recorder?: RecorderOnlyView; rename: RenameView; remove: RemoveView;
  notice?: SessionsNotice; dismissNotice(): void; focus?: SessionsFocus;
}

type ImportStage =
  | { kind: "idle" } | { kind: "checking" } | { kind: "review"; files: File[]; view: PartsReview } | { kind: "importing"; progress: string };
type EntryRecord =
  | { status: "idle" } | { status: "loading"; id: string }
  | { status: "ready"; id: string; parquet?: ParquetRecording; drivers?: DriverFact[]; sources?: ReadonlySet<string> }
  | { status: "error"; id: string; message: string };
type RecorderList = { status: "loading" | "ready" | "error"; sessions: RecorderSessionSummary[]; error?: string };
type RequestFocus = (target: SessionsFocusTarget) => void;
type SelectedFacts = { id?: string; origin: EntryOrigin; filesMissing: boolean };

const idleStage: ImportStage = { kind: "idle" };
const idleRecord: EntryRecord = { status: "idle" };
const simulatorOptions: readonly SelectOption[] = [
  { value: "", label: sessionsCopy.detectGame }, ...gameOptions.filter(option => option.value !== "all"),
];

function errorMessage(failure: unknown, fallback: string): string {
  return failure instanceof Error && failure.message ? failure.message : fallback;
}

function recorderReachable(): boolean {
  const snapshot = getRecorderSnapshot();
  return snapshot.mode === "local" && snapshot.reachable;
}

function recorderRecording(): boolean {
  const snapshot = getRecorderSnapshot();
  return snapshot.mode === "local" && snapshot.reachable && snapshot.status?.recording === true;
}

function useRecorderLink(): { reachable: boolean; recording: boolean } {
  const reachable = useSyncExternalStore(subscribeRecorder, recorderReachable, recorderReachable);
  const recording = useSyncExternalStore(subscribeRecorder, recorderRecording, recorderRecording);
  return useMemo(() => ({ reachable, recording }), [reachable, recording]);
}

async function readEntryRecord(id: string, format: "json" | "parquet"): Promise<EntryRecord> {
  const library = await import("../../../telemetry/library");
  if (format === "parquet") {
    const parquet = await library.getParquet(id);
    return parquet ? { status: "ready", id, parquet } : { status: "error", id, message: openSlotCopy.missing };
  }
  const document = await library.getSession(id);
  return document
    ? { status: "ready", id, drivers: jsonDrivers(document.rows), sources: rowSources(document.rows, document.id) }
    : { status: "error", id, message: openSlotCopy.missing };
}

async function renameStored(entry: LibraryEntry, name: string): Promise<void> {
  const library = await import("../../../telemetry/library");
  if (entry.format === "parquet") {
    const recording = await library.getParquet(entry.id);
    if (!recording) throw new Error(openSlotCopy.missing);
    await library.saveParquet({ ...recording, index: { ...recording.index, name } });
    return;
  }
  const document = await library.getSession(entry.id);
  if (!document) throw new Error(openSlotCopy.missing);
  await library.saveSession({ ...document, name });
}

function recorderUrls(record: EntryRecord): string[] | undefined {
  if (record.status !== "ready" || !record.parquet) return undefined;
  return record.parquet.sources.flatMap(source => ("url" in source ? [source.url] : []));
}

function recordSources(record: EntryRecord): CandidateSources {
  if (record.status === "ready") return record.sources ?? new Set([record.id]);
  return record.status === "error" ? "unreadable" : "reading";
}

function recordOrigin(record: EntryRecord): EntryOrigin {
  return record.status === "ready" && record.sources ? combinedOrigin(record.sources) : undefined;
}

function useSelection() {
  const route = useAppRoute();
  const history = useHistory();
  const selectedId = route?.name === "sessions" ? route.sessionId : undefined;
  const pushed = useRef(false);
  useEffect(() => { if (!selectedId) pushed.current = false; }, [selectedId]);
  const select = useCallback((id: string) => {
    if (id === selectedId) return;
    const path = routePath({ name: "sessions", sessionId: id });
    if (selectedId) history.replace(path);
    else {
      pushed.current = true;
      history.push(path);
    }
  }, [history, selectedId]);
  const closeDetail = useCallback(() => {
    if (!selectedId) return;
    if (pushed.current) {
      pushed.current = false;
      history.goBack();
    } else history.replace(routePath({ name: "sessions" }));
  }, [history, selectedId]);
  return useMemo(() => ({ selectedId, select, closeDetail }), [selectedId, select, closeDetail]);
}

function useFocusRequest(): { focus?: SessionsFocus; requestFocus: RequestFocus } {
  const [focus, setFocus] = useState<SessionsFocus>();
  const key = useRef(0);
  const requestFocus = useCallback((target: SessionsFocusTarget) => {
    key.current += 1;
    setFocus({ ...target, key: key.current });
  }, []);
  return { focus, requestFocus };
}

function useFilterView(entries: LibraryEntry[], selectedId: string | undefined) {
  const [filters, setFilters] = useState<SessionFilters>(defaultFilters);
  const shown = useMemo(() => filterSessions(entries, filters), [entries, filters]);
  const rows = useMemo(() => shown.map(entry => sessionRow(entry, selectedId)), [shown, selectedId]);
  const view = useMemo<FilterView>(() => {
    const active = isFiltered(filters);
    return {
      value: filters, active, countText: countText(shown.length, entries.length, active),
      noMatchText: shown.length || !entries.length ? undefined : noMatchText(filters), gameOptions, storageOptions, sortOptions,
      setQuery: query => setFilters(current => ({ ...current, query })),
      setGame: value => setFilters(current => ({ ...current, game: parseGameFilter(value) })),
      setStorage: value => setFilters(current => ({ ...current, storage: parseStorageFilter(value) })),
      setSort: value => setFilters(current => ({ ...current, sort: parseSort(value) })),
      clearSearch: () => setFilters(current => ({ ...current, query: "" })),
      clearFilters: () => setFilters(current => ({ ...defaultFilters, sort: current.sort })),
    };
  }, [filters, shown.length, entries.length]);
  return { view, shown, rows };
}

function useEntryRecord(entry: LibraryEntry | undefined): EntryRecord {
  const [record, setRecord] = useState<EntryRecord>(idleRecord);
  const id = entry?.id;
  const format = entry?.format;
  const version = entry ? [entry.storage, entry.rowCount, entry.lapCount, entry.partCount, entry.byteSize, entry.createdAt].join("|") : "";
  useEffect(() => {
    if (!id || !format) {
      setRecord(idleRecord);
      return undefined;
    }
    let live = true;
    setRecord({ status: "loading", id });
    readEntryRecord(id, format).then(
      result => { if (live) setRecord(result); },
      (failure: unknown) => { if (live) setRecord({ status: "error", id, message: readerErrorText(errorMessage(failure, sessionsCopy.readFailed)) }); },
    );
    return () => { live = false; };
  }, [id, format, version]);
  return record.status !== "idle" && record.id !== id ? idleRecord : record;
}

function usePartsCheck(entry: LibraryEntry | undefined, record: EntryRecord, reachable: boolean) {
  const [result, setResult] = useState<{ key: string; check: PartsCheck }>();
  const [nonce, setNonce] = useState(0);
  const reference = !browserOnly && entry?.storage === "recorder-reference";
  const urls = reference ? recorderUrls(record) : undefined;
  const key = urls?.join("\n");
  useEffect(() => {
    if (key === undefined) return undefined;
    let live = true;
    setResult({ key, check: "checking" });
    checkPartsAvailable(key.split("\n")).then(
      check => { if (live) setResult({ key, check }); },
      () => { if (live) setResult({ key, check: "unreachable" }); },
    );
    return () => { live = false; };
  }, [key, reachable, nonce]);
  const recheck = useCallback(() => setNonce(value => value + 1), []);
  const check: PartsCheck = key === undefined ? "idle" : result?.key === key ? result.check : "checking";
  return { check, recheck, reference };
}

function useRecorderOnly(enabled: boolean, library: Pick<LibraryView, "status" | "retry">, entries: LibraryEntry[],
  link: { reachable: boolean; recording: boolean }): RecorderOnlyView {
  const libraryReady = library.status === "ready";
  const actions = useRecorderActions();
  const [list, setList] = useState<RecorderList>({ status: "loading", sessions: [] });
  const [nonce, setNonce] = useState(0);
  const [addingId, setAddingId] = useState<string>();
  const [addingAll, setAddingAll] = useState(false);
  const [result, setResult] = useState<SessionsNotice>();
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    setList(current => (current.status === "ready" ? current : { status: "loading", sessions: [] }));
    actions.listRecorderSessions().then(
      sessions => { if (live) setList({ status: "ready", sessions }); },
      (failure: unknown) => { if (live) setList({ status: "error", sessions: [], error: recorderListErrorText(failure, recorderReachable()) }); },
    );
    return () => { live = false; };
  }, [enabled, actions, link.reachable, link.recording, nonce]);
  const ids = useMemo(() => new Set(entries.map(entry => entry.id)), [entries]);
  const missing = useMemo(() => (libraryReady && list.status === "ready" ? recorderOnlySessions(list.sessions, ids) : []),
    [libraryReady, list, ids]);
  const rows = useMemo(() => missing.map(recorderOnlyRow), [missing]);
  const busy = addingId !== undefined || addingAll;

  const add = useCallback((id: string) => {
    const session = missing.find(item => item.id === id);
    if (!session || busy) return;
    setAddingId(id);
    setResult(undefined);
    actions.addRecorderSession(id).then(() => {
      const text = addedText(session.name);
      setResult({ tone: "info", text });
      announce(text);
    }, (failure: unknown) => setResult({ tone: "error", text: addFailedText({ name: session.name, reason: failureReason(failure) }) }))
      .finally(() => setAddingId(undefined));
  }, [actions, missing, busy]);

  const addAll = useCallback(() => {
    if (busy || !missing.length) return;
    const targets = [...missing];
    setAddingAll(true);
    setResult(undefined);
    void (async () => {
      let added = 0;
      const failures: Array<{ name: string; reason: string }> = [];
      for (const session of targets) {
        if (!alive.current) return;
        setAddingId(session.id);
        try {
          await actions.addRecorderSession(session.id);
          added += 1;
        } catch (failure) {
          failures.push({ name: session.name, reason: failureReason(failure) });
        }
      }
      const text = addAllResultText(added, failures);
      setAddingId(undefined);
      setAddingAll(false);
      setResult({ tone: failures.length ? "error" : "info", text });
      if (!failures.length) announce(text);
    })();
  }, [actions, missing, busy]);

  const libraryFailed = library.status === "error";
  const { retry: retryLibrary } = library;
  const refresh = useCallback(() => {
    setNonce(value => value + 1);
    if (libraryFailed) retryLibrary();
  }, [libraryFailed, retryLibrary]);
  const waiting = !libraryReady && list.status === "ready";
  const status = waiting ? (libraryFailed ? "error" : "loading") : list.status;
  const error = waiting && libraryFailed ? sessionsCopy.recorderNeedsLibrary : list.error;
  return useMemo(() => ({
    status, heading: recorderOnlyHeading(status === "ready" ? rows.length : undefined), rows, error,
    emptyText: status === "ready" && !rows.length ? sessionsCopy.recorderNoneMissing : undefined,
    addingId, addingAll, result, add, addAll, refresh,
  }), [status, rows, error, addingId, addingAll, result, add, addAll, refresh]);
}

function useImportFlow(onImported: (outcome: ImportedOutcome, chosen: Simulator | undefined) => void): ImportView {
  const [open, setOpen] = useState(false);
  const [simulator, setSimulator] = useState("");
  const [stage, setStage] = useState<ImportStage>(idleStage);
  const [error, setError] = useState<string>();
  const [info, setInfo] = useState<string>();
  const [conflict, setConflict] = useState<string>();
  const resolver = useRef<(decision: ConflictDecision) => void>();
  const running = useRef<AbortController>();
  const busyRef = useRef(false);
  const announcedAt = useRef(Number.NEGATIVE_INFINITY);

  const resolveConflict = useCallback((decision: ConflictDecision) => {
    const resolve = resolver.current;
    resolver.current = undefined;
    setConflict(undefined);
    resolve?.(decision);
  }, []);

  useEffect(() => () => {
    running.current?.abort();
    resolver.current?.("cancel");
  }, []);

  const report = useCallback((progress: string) => {
    setStage({ kind: "importing", progress });
    const now = Date.now();
    if (!announceDue(announcedAt.current, now)) return;
    announcedAt.current = now;
    announce(progress);
  }, []);

  const askConflict = useCallback((existing: LibraryEntry) => new Promise<ConflictDecision>(resolve => {
    resolver.current = resolve;
    setConflict(conflictText(existing.name));
  }), []);

  const run = useCallback(async (files: File[]) => {
    const controller = new AbortController();
    const chosen = parseSimulator(simulator);
    running.current = controller;
    busyRef.current = true;
    announcedAt.current = Number.NEGATIVE_INFINITY;
    setError(undefined);
    setInfo(undefined);
    setStage({ kind: "importing", progress: uiCopy.working });
    try {
      const outcome = await importFiles(files, { simulator: chosen, signal: controller.signal, onProgress: report, onConflict: askConflict });
      setStage(idleStage);
      if (outcome.kind === "cancelled") {
        setInfo(sessionsCopy.importCancelled);
        announce(sessionsCopy.importCancelled);
        return;
      }
      setOpen(false);
      onImported(outcome, chosen);
    } catch (failure) {
      setStage(idleStage);
      setError(errorMessage(failure, "The import failed."));
    } finally {
      if (running.current === controller) running.current = undefined;
      busyRef.current = false;
      resolveConflict("cancel");
    }
  }, [simulator, report, askConflict, onImported, resolveConflict]);

  const choose = useCallback((files: File[]) => {
    if (!files.length || busyRef.current) return;
    busyRef.current = true;
    setOpen(true);
    setError(undefined);
    setInfo(undefined);
    setStage({ kind: "checking" });
    void (async () => {
      let plan: ImportPlan;
      try {
        plan = planImport(await Promise.all(files.map(selectedFile)));
      } catch (failure) {
        busyRef.current = false;
        setStage(idleStage);
        setError(importErrorText(fileLabel(files.map(file => file.name).sort((a, b) => a.localeCompare(b))), failure));
        return;
      }
      busyRef.current = false;
      const review = partsReview(plan);
      if (review) {
        setStage({ kind: "review", files, view: review });
        return;
      }
      const block = blockedText(plan);
      if (block) {
        setStage(idleStage);
        setError(block);
        return;
      }
      await run(files);
    })();
  }, [run]);

  const confirmParts = useCallback((choice: PartsChoice) => {
    if (stage.kind !== "review" || stage.view.blocked || busyRef.current) return;
    const { files, view } = stage;
    void run(choice === "all" ? files : files.filter(file => !view.copies.includes(file.name)));
  }, [stage, run]);

  const cancel = useCallback(() => {
    if (running.current) {
      running.current.abort();
      resolveConflict("cancel");
    } else if (stage.kind === "review") setStage(idleStage);
  }, [stage.kind, resolveConflict]);

  const close = useCallback(() => {
    cancel();
    setOpen(false);
    setError(undefined);
    setInfo(undefined);
  }, [cancel]);

  const openDialog = useCallback(() => {
    setOpen(true);
    if (!busyRef.current) {
      setError(undefined);
      setInfo(undefined);
    }
  }, []);

  return useMemo<ImportView>(() => ({
    open, stage: stage.kind, busy: stage.kind === "checking" || stage.kind === "importing",
    progress: stage.kind === "importing" ? stage.progress : stage.kind === "checking" ? uiCopy.checking : undefined,
    progressPart: stage.kind === "importing" ? progressValue(stage.progress) : undefined,
    multipart: stage.kind === "review" ? stage.view : undefined,
    conflict: conflict === undefined ? undefined : { text: conflict, resolve: resolveConflict },
    error, info, simulator, simulatorOptions, openDialog, close, choose, setSimulator, confirmParts, cancel,
  }), [open, stage, conflict, resolveConflict, error, info, simulator, openDialog, close, choose, confirmParts, cancel]);
}

function useRenameFlow(entries: LibraryEntry[], openSession: OpenSessionApi, refresh: () => Promise<void>, requestFocus: RequestFocus): RenameView {
  const [state, setState] = useState<{ id: string; value: string; error?: string; busy: boolean }>();
  const start = useCallback((id: string) => {
    const entry = entries.find(item => item.id === id);
    if (entry) setState({ id, value: entry.name, busy: false });
  }, [entries]);
  const setValue = useCallback((value: string) => setState(current => current && { ...current, value, error: undefined }), []);
  const finish = useCallback((id: string) => {
    setState(undefined);
    requestFocus({ target: "rename", id });
  }, [requestFocus]);
  const cancel = useCallback(() => {
    if (state && !state.busy) finish(state.id);
  }, [state, finish]);
  const save = useCallback(() => {
    if (!state || state.busy) return;
    const entry = entries.find(item => item.id === state.id);
    if (!entry) {
      setState(undefined);
      return;
    }
    const problem = renameProblem(state.value);
    if (problem) {
      setState({ ...state, error: problem });
      return;
    }
    const name = state.value.trim();
    if (name === entry.name) {
      finish(entry.id);
      return;
    }
    setState({ ...state, busy: true, error: undefined });
    void (async () => {
      try {
        await renameStored(entry, name);
        await refresh();
        await openSession.refreshIfOpen(entry.id);
        announce(renamedText(name));
        finish(entry.id);
      } catch (failure) {
        setState({ ...state, busy: false, error: readerErrorText(errorMessage(failure, "The session could not be renamed.")) });
      }
    })();
  }, [state, entries, refresh, openSession, finish]);
  return useMemo(() => ({
    id: state?.id, value: state?.value ?? "", error: state?.error, busy: state?.busy ?? false, maxLength: sessionsCopy.nameMaxLength,
    start, setValue, save, cancel,
  }), [state, start, setValue, save, cancel]);
}

function useRemoveFlow(entries: LibraryEntry[], visibleIds: string[], openSession: OpenSessionApi, selection: ReturnType<typeof useSelection>,
  requestFocus: RequestFocus, selected: SelectedFacts): RemoveView {
  const [state, setState] = useState<{ id: string; busy: boolean; error?: string }>();
  const entry = state ? entries.find(item => item.id === state.id) : undefined;
  const facts = entry && selected.id === entry.id ? selected : undefined;
  const origin = entry ? savedComparisonOrigin(openSession.state, entry.id) ?? facts?.origin : undefined;
  const filesMissing = facts?.filesMissing ?? false;
  const start = useCallback((id: string) => setState({ id, busy: false }), []);
  const cancel = useCallback(() => setState(current => (current?.busy ? current : undefined)), []);
  const confirm = useCallback(() => {
    if (!state || state.busy) return;
    const target = focusAfterRemove(visibleIds, state.id);
    const removed = entries.find(item => item.id === state.id);
    setState({ ...state, busy: true, error: undefined });
    void (async () => {
      try {
        await removeFromLibrary(state.id);
        openSession.closeEntry(state.id);
        setState(undefined);
        if (removed) announce(removedText(removed, filesMissing));
        if (selection.selectedId === state.id) selection.closeDetail();
        requestFocus(target.kind === "row" ? { target: "row", id: target.id } : { target: "import" });
      } catch (failure) {
        setState({ ...state, busy: false, error: errorMessage(failure, sessionsCopy.removeFailed) });
      }
    })();
  }, [state, visibleIds, entries, openSession, selection, requestFocus, filesMissing]);
  const message = entry ? removeConfirmText(entry, origin, { filesMissing }) : undefined;
  return useMemo(() => ({ id: state?.id, message, busy: state?.busy ?? false, error: state?.error, start, confirm, cancel }),
    [state, message, start, confirm, cancel]);
}

function useOpenFlow(openSession: OpenSessionApi): OpenView {
  const [pendingId, setPendingId] = useState<string>();
  const { state, openInAnalyse } = openSession;
  const request = useCallback((id: string) => {
    const comparable = comparableEntry(state);
    if (comparable?.id === id || replaceWarning(state, "open-library").kind === "none") openInAnalyse(id);
    else setPendingId(id);
  }, [state, openInAnalyse]);
  const confirm = useCallback(() => {
    setPendingId(undefined);
    if (pendingId) openInAnalyse(pendingId);
  }, [pendingId, openInAnalyse]);
  const cancel = useCallback(() => setPendingId(undefined), []);
  return useMemo(() => ({ pendingId, request, confirm, cancel }), [pendingId, request, confirm, cancel]);
}

function useCompareFlow(openSession: OpenSessionApi, entry: LibraryEntry | undefined, record: EntryRecord): CompareView | undefined {
  const { state, openComparison } = openSession;
  const open = comparableEntry(state);
  const sources = useMemo(() => (open ? comparisonSources(open) : undefined), [open]);
  const candidateSources = useMemo(() => recordSources(record), [record]);
  const eligibility = useMemo(() => (entry ? compareEligibility(state, entry, sources, candidateSources) : undefined),
    [state, entry, sources, candidateSources]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const id = entry?.id;
  useEffect(() => {
    setError(undefined);
    setPending(false);
  }, [id]);
  const go = useCallback(() => {
    if (!id) return;
    setBusy(true);
    setError(undefined);
    openComparison(id).catch((failure: unknown) => setError(readerErrorText(errorMessage(failure, "The comparison failed."))))
      .finally(() => setBusy(false));
  }, [id, openComparison]);
  const run = useCallback(() => {
    if (!eligibility?.eligible || busy) return;
    if (replaceWarning(state, "open-comparison").kind !== "none") setPending(true);
    else go();
  }, [eligibility, busy, state, go]);
  const confirm = useCallback(() => {
    setPending(false);
    go();
  }, [go]);
  const cancel = useCallback(() => setPending(false), []);
  return useMemo(() => (eligibility ? { eligibility, label: compareCopy.action, busy, error, pending, run, confirm, cancel } : undefined),
    [eligibility, busy, error, pending, run, confirm, cancel]);
}

function contentsOf(entry: LibraryEntry, record: EntryRecord): DetailView["contents"] {
  if (record.status === "ready") {
    return { status: "ready", lines: contentsLines(entry, record.parquet ? record.parquet.index.participants.length : record.drivers) };
  }
  if (record.status === "error") return { status: "error", lines: contentsLines(entry), error: record.message };
  return { status: "loading", lines: contentsLines(entry) };
}

export function useRecordingNow(): RecordingNowView | undefined {
  const { recording, name } = useRecorderSummary();
  return useMemo(() => (recording
    ? { text: recordingNowText(name), actionLabel: sessionsCopy.goToLive, livePath: routePath({ name: "live" }) } : undefined),
  [recording, name]);
}

export function useSessionsView(): SessionsView {
  const catalogue = useLibraryCatalogue();
  const openSession = useOpenSession();
  const link = useRecorderLink();
  const selection = useSelection();
  const { focus, requestFocus } = useFocusRequest();
  const [notice, setNotice] = useState<SessionsNotice>();
  const { entries, status } = catalogue;
  const { view: filters, shown, rows } = useFilterView(entries, selection.selectedId);
  const visibleIds = useMemo(() => shown.map(entry => entry.id), [shown]);
  const selectedEntry = useMemo(() => entries.find(entry => entry.id === selection.selectedId), [entries, selection.selectedId]);
  const record = useEntryRecord(selectedEntry);
  const parts = usePartsCheck(selectedEntry, record, link.reachable);
  const compare = useCompareFlow(openSession, selectedEntry, record);
  const library = useMemo<LibraryView>(() => ({
    status, error: catalogue.error, total: entries.length, empty: status === "ready" && !entries.length,
    retry: () => { void catalogue.refresh(); },
  }), [status, catalogue, entries.length]);
  const recorder = useRecorderOnly(!browserOnly, library, entries, link);
  const open = useOpenFlow(openSession);
  const rename = useRenameFlow(entries, openSession, catalogue.refresh, requestFocus);
  const origin = selectedEntry ? savedComparisonOrigin(openSession.state, selectedEntry.id) ?? recordOrigin(record) : undefined;
  const filesMissing = parts.reference && parts.check === "missing";
  const selectedFacts = useMemo<SelectedFacts>(() => ({ id: selectedEntry?.id, origin, filesMissing }),
    [selectedEntry?.id, origin, filesMissing]);
  const remove = useRemoveFlow(entries, visibleIds, openSession, selection, requestFocus, selectedFacts);
  const { select } = selection;

  const onImported = useCallback((outcome: ImportedOutcome, chosen: Simulator | undefined) => {
    const imported = librarySnapshot().entries.find(entry => entry.id === outcome.id);
    const text = [importDoneText(outcome), gameNoteText(chosen, imported?.simulator)].filter(Boolean).join(" ");
    setNotice({ tone: "info", text });
    announce(text);
    select(outcome.id);
    requestFocus({ target: "open", id: outcome.id });
  }, [select, requestFocus]);
  const importer = useImportFlow(onImported);

  const detail = useMemo<DetailView | undefined>(() => {
    const id = selection.selectedId;
    if (!id) return undefined;
    if (!selectedEntry) {
      const missing = status === "ready" ? "missing" : status === "error" ? "unavailable" : "loading";
      return { id, status: missing, contents: { status: "loading", lines: [] } };
    }
    const ready = record.status === "ready" ? record : undefined;
    return {
      id, status: "ready", entry: selectedEntry, text: detailText(selectedEntry, origin, filesMissing), contents: contentsOf(selectedEntry, record),
      parts: ready?.parquet
        ? { note: partsNote(selectedEntry.storage), rows: partRows(ready.parquet.sources, ready.parquet.index.parts) } : undefined,
      files: parts.reference ? { check: parts.check, text: partsCheckText(parts.check, link.reachable), recheck: parts.recheck } : undefined,
      compare,
    };
  }, [selection.selectedId, selectedEntry, status, record, origin, filesMissing, parts, link.reachable, compare]);

  const dismissNotice = useCallback(() => setNotice(undefined), []);

  return {
    mode: browserOnly ? "pages" : "local", library, filters, rows, selectedId: selection.selectedId, select,
    closeDetail: selection.closeDetail, detail, open, importer, recorder: browserOnly ? undefined : recorder, rename, remove,
    notice, dismissNotice, focus,
  };
}
