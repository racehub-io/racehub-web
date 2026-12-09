import { MutableRefObject, RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHistory } from "react-router-dom";
import { announce } from "../../../app/announce";
import { withUnit } from "../../../app/format";
import { openHelp } from "../../../app/help";
import { routePath } from "../../../app/routes";
import { useNow } from "../../../app/useNow";
import { lastRecordingText, receiverChecks, receiverHeadline, receiverNowText } from "../../../recorder/receiverChecks";
import { captureResultText } from "../../../recorder/recorderSummary";
import { previewRowLimit } from "../../../recorder/recorderStore";
import { useRecorderActions, useRecorderSnapshot, useRecorderSummary } from "../../../recorder/useRecorder";
import { replaceWarning } from "../../../workspace/openSlot";
import { useOpenSession } from "../../../workspace/useOpenSession";
import { captureSummary, liveState, timingDetails, withoutRepeat } from "./liveState";
import {
  driverRows, effectiveSort, focusedDriver, resolveSelection, sortOptions, speedTrace, tableColumns, tableNotes,
} from "./monitorView";
import {
  defaultEngine, engineCopy, engineOptions, gameOptions, nameMaxLength, nameProblem, portNote, portText,
  sampleRateProblem, scopeOptions, setupCopy, sourceCopy, startConfig,
} from "./setupCopy";
import { readSetupChoice, writeSetupChoice } from "./setupStorage";
import type { CheckResult, CheckState } from "../../../recorder/receiverChecks";
import type { RecorderActions } from "../../../recorder/useRecorder";
import type { RecorderSnapshot, Simulator } from "../../../recorder/types";
import type { ReplaceIntent } from "../../../workspace/ReplaceConfirm";
import type { OpenSessionApi } from "../../../workspace/useOpenSession";
import type {
  CaptureBarView, DetailGroup, DriversAreaView, LiveNotice, LiveStateId, PrimaryActionView, ResultCardView,
} from "./liveState";
import type { MonitorState } from "./monitor";
import type { ColumnView, DriverRowView, FocusedDriverView, SortKey, SpeedTraceView } from "./monitorView";
import type { CopyLine, Engine, LiveSetup, Scope, SetupOption } from "./setupCopy";
import type { SetupChoice } from "./setupStorage";

export const liveViewCopy = {
  heading: "Live",
  openPreview: "Open live preview in Analyse",
  previewWaiting: "Waiting for driving values in the preview.",
  previewFailed: "The live preview could not open.",
  freeze: "Freeze display",
  resume: "Resume",
  tableView: "Table view",
  addFailed: "Could not add the recording to this browser.",
  frozenAt: (time: string) => `Display frozen at ${time}. Values can be old. Recording continues.`,
  recordingStarted: "Recording started",
  saving: "Saving",
  saved: (name: string) => `Saved ${name}`,
  unreachable: "Recorder not reachable",
  reachableAgain: "Recorder reachable again",
  source: "1 Source",
  receiver: "2 Receiver",
  sourceLocked: "1 Source - Setup locked",
  edit: "Edit",
  sourcesHelp: "Help: Sources",
  liveStatusHelp: "Help: Live status",
  aboutEngine: "About this engine",
  newTab: "(opens in a new tab)",
  checks: "Checks",
  drivers: "Drivers",
  driversCount: (count: number) => `Drivers (${count})`,
  driversTable: "Drivers table",
  sort: "Sort",
  details: "Details",
  participantId: "Full participant ID",
  speedTrace: "Speed trace",
  speedHeading: `Speed, last ${withUnit(60, "s")}`,
  traceStart: `${withUnit(60, "s")} ago`,
  traceEnd: "Now",
  timing: "Timing and capture details",
  rec: "REC",
} as const;

export interface CaptureBarModel {
  bar: CaptureBarView;
  summary: string[];
  primary: PrimaryActionView;
  primaryRef: RefObject<HTMLButtonElement>;
  onPrimary(): void;
  onRetry(): void;
  notices: LiveNotice[];
  errorRef: RefObject<HTMLDivElement>;
  captureLoss?: string;
}

export interface SourceSetupModel {
  values: LiveSetup;
  locked: boolean;
  lockedText: string;
  games: Array<SetupOption<Simulator>>;
  engines: Array<SetupOption<Engine>>;
  scopes: Array<SetupOption<Scope>>;
  showRate: boolean;
  rateError?: string;
  nameError?: string;
  nameHint: string;
  nameMaxLength: number;
  port: string;
  portNote: string;
  sourceLines: CopyLine[];
  engineLine: CopyLine;
  setSimulator(value: Simulator): void;
  setEngine(value: Engine): void;
  setScope(value: Scope): void;
  setSampleHz(value: string): void;
  setName(value: string): void;
  openSourcesHelp(): void;
}

export interface ReceiverChecksModel {
  items: CheckResult[];
  headline: { state: CheckState; text: string };
  needsAttention: boolean;
  lastRecording?: string;
  receiverNow?: string;
  retry(): void;
  openHelp(): void;
}

export interface FreezeModel { available: boolean; frozen: boolean; text?: string; toggle(): void; resume(): void }

export interface DriversModel {
  area: DriversAreaView;
  rows: DriverRowView[];
  columns: ColumnView[];
  notes: string[];
  sort: SortKey;
  sortOptions: Array<{ value: SortKey; label: string }>;
  setSort(key: SortKey): void;
  selectedId?: string;
  select(id: string): void;
  freeze: FreezeModel;
  tableView: boolean;
  setTableView(on: boolean): void;
}

export interface PreviewModel {
  shown: boolean;
  label: string;
  disabledReason?: string;
  error?: string;
  request(): void;
}

export interface ResultModel extends ResultCardView {
  headingRef: RefObject<HTMLHeadingElement>;
  adding: boolean;
  addError?: string;
  showInSessions(): void;
  openInAnalyse(): void;
  addFromRecorder(): void;
}

export interface ReplaceModel { intent: ReplaceIntent; onConfirm(): void; onCancel(): void }

export interface LiveViewModel {
  mode: RecorderSnapshot["mode"];
  stateId: LiveStateId;
  recording: boolean;
  heading: string;
  captureBar: CaptureBarModel;
  setup: SourceSetupModel;
  checks: ReceiverChecksModel;
  drivers: DriversModel;
  focused?: FocusedDriverView;
  trace: SpeedTraceView;
  dashboardMonitor: MonitorState;
  dashboardNow: number;
  dashboardSimulator: Simulator;
  preview: PreviewModel;
  replace?: ReplaceModel;
  result?: ResultModel;
  timing: DetailGroup[];
}

interface Frozen { monitor: MonitorState; at: number; recordingId: string | null }

interface PendingReplace { intent: ReplaceIntent; run(): void }

function errorText(failure: unknown, fallback: string): string {
  return failure instanceof Error && failure.message ? failure.message : fallback;
}

function frozenTime(at: number): string {
  return new Intl.DateTimeFormat(undefined, { timeStyle: "medium" }).format(new Date(at));
}

function setupValues(snapshot: RecorderSnapshot, choice: SetupChoice): LiveSetup {
  const status = snapshot.status;
  if (status?.recording && status.simulator) {
    return {
      simulator: status.simulator, engine: status.engine ?? choice.engine ?? defaultEngine(status.nativeAvailable),
      scope: status.scope ?? choice.scope ?? status.limits?.defaultScope ?? "player",
      sampleHz: status.sampleHz ? String(status.sampleHz) : choice.sampleHz ?? "", name: status.name ?? "",
    };
  }
  const limits = status?.limits;
  return {
    simulator: choice.simulator,
    engine: choice.engine ?? defaultEngine(status?.nativeAvailable),
    scope: choice.scope ?? limits?.defaultScope ?? "player",
    sampleHz: choice.sampleHz ?? (limits ? String(limits.defaultSampleHz) : ""),
    name: choice.name,
  };
}

let rememberedChoice: SetupChoice = { simulator: "f1", name: "" };

function useLiveSetup(snapshot: RecorderSnapshot) {
  const [choice, setChoice] = useState<SetupChoice>(() => readSetupChoice() ?? rememberedChoice);
  useEffect(() => {
    rememberedChoice = choice;
    writeSetupChoice(choice);
  }, [choice]);
  const synced = useRef<string | null | undefined>(undefined);
  const status = snapshot.status;
  const recordingKey = status?.recording ? `${status.recordingId ?? ""}:${status.simulator ?? ""}` : null;
  useEffect(() => {
    if (!status?.recording || !status.simulator || synced.current === recordingKey) return;
    synced.current = recordingKey;
    const simulator = status.simulator;
    setChoice(previous => ({
      simulator, name: "",
      engine: status.engine ?? previous.engine, scope: status.scope ?? previous.scope,
      sampleHz: status.sampleHz ? String(status.sampleHz) : previous.sampleHz,
    }));
  }, [recordingKey, status]);
  const values = useMemo(() => setupValues(snapshot, choice), [snapshot, choice]);
  const update = useCallback((patch: Partial<SetupChoice>) => setChoice(previous => ({ ...previous, ...patch })), []);
  return { values, update };
}

function useTickMonitor(monitor: MonitorState, now: number): MonitorState {
  const epoch = `${monitor.sourceSession ?? ""}:${monitor.drivers.size === 0}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Sample the monitor on each tick or when the session or driver availability changes.
  return useMemo(() => monitor, [now, epoch]);
}

function useFreeze(snapshot: RecorderSnapshot, recording: boolean, shown: MonitorState) {
  const [frozen, setFrozen] = useState<Frozen>();
  const recordingId = snapshot.status?.recording ? snapshot.status.recordingId ?? null : null;
  useEffect(() => {
    if (frozen && (!recording || frozen.recordingId !== recordingId)) setFrozen(undefined);
  }, [frozen, recording, recordingId]);
  const available = recording && shown.drivers.size > 0;
  const toggle = useCallback(() => {
    setFrozen(previous => previous ? undefined : { monitor: shown, at: Date.now(), recordingId });
  }, [shown, recordingId]);
  const resume = useCallback(() => setFrozen(undefined), []);
  const active = frozen && recording && frozen.recordingId === recordingId ? frozen : undefined;
  const model: FreezeModel = {
    available, frozen: active !== undefined, toggle, resume,
    ...(active ? { text: liveViewCopy.frozenAt(frozenTime(active.at)) } : {}),
  };
  return { model, monitor: active?.monitor ?? shown, at: active?.at };
}

function useLiveAnnouncements(snapshot: RecorderSnapshot, recording: boolean): void {
  const previous = useRef({ recording, pending: snapshot.pending, result: snapshot.result, reachable: snapshot.reachable,
    checked: snapshot.checkedAt !== undefined });
  useEffect(() => {
    const before = previous.current;
    const checked = snapshot.checkedAt !== undefined;
    if (recording && !before.recording) announce(liveViewCopy.recordingStarted);
    if (snapshot.pending === "stop" && before.pending !== "stop") announce(liveViewCopy.saving);
    if (snapshot.result && snapshot.result !== before.result) {
      announce(snapshot.result.kind === "saved" ? liveViewCopy.saved(snapshot.result.name) : captureResultText(snapshot.result));
    }
    if (checked && !snapshot.reachable && (before.reachable || !before.checked)) announce(liveViewCopy.unreachable);
    if (snapshot.reachable && !before.reachable && before.checked) announce(liveViewCopy.reachableAgain);
    previous.current = { recording, pending: snapshot.pending, result: snapshot.result, reachable: snapshot.reachable, checked };
  }, [recording, snapshot.pending, snapshot.result, snapshot.reachable, snapshot.checkedAt]);
}

interface FocusTargets {
  primaryRef: RefObject<HTMLButtonElement>;
  resultHeadingRef: RefObject<HTMLHeadingElement>;
  errorRef: RefObject<HTMLDivElement>;
}

function useLiveFocus(snapshot: RecorderSnapshot, recording: boolean, requested: MutableRefObject<"" | "start" | "stop">): FocusTargets {
  const primaryRef = useRef<HTMLButtonElement>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const pending = useRef(snapshot.pending);
  useEffect(() => {
    const before = pending.current;
    pending.current = snapshot.pending;
    if (snapshot.pending || !before || requested.current !== before) return;
    requested.current = "";
    if (before === "start") {
      if (recording) primaryRef.current?.focus();
      else if (snapshot.localError) errorRef.current?.focus();
      return;
    }
    if (snapshot.localError) errorRef.current?.focus();
    else if (snapshot.result) (resultHeadingRef.current ?? primaryRef.current)?.focus();
    else primaryRef.current?.focus();
  }, [snapshot.pending, snapshot.localError, snapshot.result, recording, requested]);
  return { primaryRef, resultHeadingRef, errorRef };
}

function useReplaceFlow(open: OpenSessionApi) {
  const [pendingReplace, setPendingReplace] = useState<PendingReplace>();
  const guard = useCallback((intent: ReplaceIntent, run: () => void) => {
    if (replaceWarning(open.state, intent).kind === "none") run();
    else setPendingReplace({ intent, run });
  }, [open.state]);
  const model: ReplaceModel | undefined = pendingReplace ? {
    intent: pendingReplace.intent,
    onConfirm: () => { setPendingReplace(undefined); pendingReplace.run(); },
    onCancel: () => setPendingReplace(undefined),
  } : undefined;
  return { guard, model };
}

function useLivePreview(snapshot: RecorderSnapshot, recording: boolean, open: OpenSessionApi, guard: (intent: ReplaceIntent, run: () => void) => void): PreviewModel {
  const [error, setError] = useState<string>();
  const disabledReason = snapshot.previewReady ? undefined : liveViewCopy.previewWaiting;
  useEffect(() => { if (!recording) setError(undefined); }, [recording]);
  const run = useCallback(() => {
    setError(undefined);
    open.openLivePreview().then(opened => { if (!opened) setError(liveViewCopy.previewWaiting); },
      failure => setError(errorText(failure, liveViewCopy.previewFailed)));
  }, [open]);
  const request = useCallback(() => {
    if (!recording || disabledReason) return;
    guard("open-preview", run);
  }, [recording, disabledReason, guard, run]);
  return { shown: recording, label: liveViewCopy.openPreview, request, ...(disabledReason ? { disabledReason } : {}), ...(error ? { error } : {}) };
}

interface ResultInputs {
  card: ResultCardView | undefined;
  headingRef: RefObject<HTMLHeadingElement>;
  actions: RecorderActions;
  open: OpenSessionApi;
  guard(intent: ReplaceIntent, run: () => void): void;
}

function useResultModel({ card, headingRef, actions, open, guard }: ResultInputs): ResultModel | undefined {
  const history = useHistory();
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string>();
  const sessionId = card?.sessionId;
  useEffect(() => { setAddError(undefined); }, [sessionId]);
  const showInSessions = useCallback(() => {
    if (sessionId) history.push(routePath({ name: "sessions", sessionId }));
  }, [history, sessionId]);
  const openInAnalyse = useCallback(() => {
    if (sessionId) guard("open-library", () => open.openInAnalyse(sessionId));
  }, [guard, open, sessionId]);
  const addFromRecorder = useCallback(() => {
    if (!sessionId || adding) return;
    setAdding(true);
    setAddError(undefined);
    actions.addRecorderSession(sessionId)
      .catch(failure => setAddError(errorText(failure, liveViewCopy.addFailed)))
      .finally(() => setAdding(false));
  }, [actions, adding, sessionId]);
  if (!card) return undefined;
  return { ...card, headingRef, adding, showInSessions, openInAnalyse, addFromRecorder, ...(addError ? { addError } : {}) };
}

function monitorSimulator(snapshot: RecorderSnapshot, fallback: Simulator): Simulator {
  const status = snapshot.status;
  if (status?.recording && status.simulator) return status.simulator;
  return snapshot.lastCapture?.simulator ?? fallback;
}

export function useLiveView(): LiveViewModel {
  const snapshot = useRecorderSnapshot();
  const summary = useRecorderSummary();
  const actions = useRecorderActions();
  const open = useOpenSession();
  const now = useNow();
  const { values, update } = useLiveSetup(snapshot);
  const requested = useRef<"" | "start" | "stop">("");
  const focus = useLiveFocus(snapshot, summary.recording, requested);
  const [chosenSort, setSort] = useState<SortKey>();
  const [selected, setSelected] = useState<string>();
  const [tableView, setTableView] = useState(false);
  const shown = useTickMonitor(snapshot.monitor, now);
  const freeze = useFreeze(snapshot, summary.recording, shown);
  const replace = useReplaceFlow(open);
  useLiveAnnouncements(snapshot, summary.recording);

  const checks = useMemo(() => receiverChecks(snapshot, values.simulator, now), [snapshot, values.simulator, now]);
  const headline = useMemo(() => withoutRepeat(receiverHeadline(checks, summary.recording), checks), [checks, summary.recording]);
  const state = useMemo(() => liveState({ snapshot, summary, checks, setup: values, now }), [snapshot, summary, checks, values, now]);

  const start = useCallback(() => {
    if (state.primary.kind !== "start" || state.primary.busy || state.primary.disabledReason) return;
    requested.current = "start";
    void actions.start(startConfig(values));
  }, [actions, state.primary, values]);
  const stop = useCallback(() => {
    if (state.primary.kind !== "stop" || state.primary.busy || state.primary.disabledReason) return;
    requested.current = "stop";
    void actions.stop();
  }, [actions, state.primary]);

  const simulator = monitorSimulator(snapshot, values.simulator);
  const sort = effectiveSort(chosenSort, freeze.monitor.drivers.values(), simulator);
  const rows = useMemo(() => driverRows(freeze.monitor, { simulator, now, sort }), [freeze.monitor, simulator, now, sort]);
  const selectedId = resolveSelection(selected, rows);
  const selectedRow = rows.find(row => row.id === selectedId);
  const preview = useLivePreview(snapshot, summary.recording, open, replace.guard);
  const result = useResultModel({ card: state.result, headingRef: focus.resultHeadingRef, actions, open, guard: replace.guard });
  const engine = snapshot.status?.recording ? snapshot.status.engine : snapshot.lastCapture?.engine;
  const port = snapshot.status?.ports?.[values.simulator];

  return {
    mode: snapshot.mode,
    stateId: state.id,
    recording: summary.recording,
    heading: liveViewCopy.heading,
    captureBar: {
      bar: state.bar, summary: captureSummary(snapshot, values), primary: state.primary, primaryRef: focus.primaryRef,
      onPrimary: state.primary.kind === "start" ? start : stop, onRetry: actions.retry, notices: state.notices, errorRef: focus.errorRef,
      ...(state.captureLoss ? { captureLoss: state.captureLoss } : {}),
    },
    setup: {
      values, locked: state.setupLocked, lockedText: setupCopy.locked,
      games: gameOptions(), engines: engineOptions(snapshot.status?.nativeAvailable, values.sampleHz), scopes: scopeOptions(),
      showRate: values.engine === "javascript", nameHint: setupCopy.nameHint, nameMaxLength,
      port: portText(typeof port === "number" ? port : undefined), portNote: portNote(values.simulator),
      sourceLines: sourceCopy(values.simulator, values.engine, typeof port === "number" ? port : undefined),
      engineLine: engineCopy(values.engine, values.sampleHz, snapshot.status?.limits),
      ...(values.engine === "javascript" && snapshot.status?.limits ? { rateError: sampleRateProblem(values.sampleHz, snapshot.status.limits) } : {}),
      ...(nameProblem(values.name) ? { nameError: nameProblem(values.name) } : {}),
      setSimulator: simulatorValue => update({ simulator: simulatorValue }),
      setEngine: engineValue => update({ engine: engineValue }),
      setScope: scopeValue => update({ scope: scopeValue }),
      setSampleHz: rate => update({ sampleHz: rate }),
      setName: name => update({ name }),
      openSourcesHelp: () => openHelp("sources"),
    },
    checks: {
      items: checks, headline, retry: actions.retry, openHelp: () => openHelp("live-status"),
      needsAttention: checks.some(item => item.state === "fail" || item.state === "warn"),
      ...(!snapshot.status?.recording && snapshot.lastCapture ? {
        lastRecording: lastRecordingText(snapshot), receiverNow: receiverNowText(snapshot, values.simulator, now),
      } : {}),
    },
    drivers: {
      area: state.drivers, rows, columns: tableColumns(simulator), notes: tableNotes(simulator, freeze.monitor.drivers.size, engine),
      sort, sortOptions: sortOptions(simulator), setSort, select: setSelected, freeze: freeze.model, tableView, setTableView,
      ...(selectedId ? { selectedId } : {}),
    },
    ...(selectedRow ? { focused: focusedDriver(selectedRow) } : {}),
    trace: speedTrace(selectedId ? freeze.monitor.drivers.get(selectedId) : undefined, now),
    dashboardMonitor: freeze.monitor,
    dashboardNow: freeze.at ?? now,
    dashboardSimulator: simulator,
    preview,
    ...(replace.model ? { replace: replace.model } : {}),
    ...(result ? { result } : {}),
    timing: timingDetails({ snapshot, simulator: values.simulator, now, previewWindow: previewRowLimit }),
  };
}
