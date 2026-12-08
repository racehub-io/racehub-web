import { countWithNoun, engineLabel, formatAge, formatBytes, formatCount, formatDateTime, gameName, withUnit } from "../../../app/format.ts";
import { captureLoss, captureLossText, checkCopy, isNativeCapture, rejectedNextAction } from "../../../recorder/receiverChecks.ts";
import { captureResultText } from "../../../recorder/recorderSummary.ts";
import { driverLimit } from "./monitorView.ts";
import { nativeEngineNote, parseSampleHz, portText, scopeLabel, setupCopy, startProblem } from "./setupCopy.ts";
import type { CheckResult } from "../../../recorder/receiverChecks";
import type { RecorderSummary } from "../../../recorder/recorderSummary";
import type { CaptureResult, RecorderSnapshot, RecorderStatus, Simulator } from "../../../recorder/types";
import type { NoticeTone } from "../../ui/helpers";
import type { LiveSetup } from "./setupCopy";

export type LiveStateId =
  | "pages" | "checking" | "disconnected" | "disconnected-recording"
  | "waiting" | "packets-idle" | "starting"
  | "recording-no-packets" | "recording-no-rows" | "metadata-only" | "recording" | "recording-quiet" | "rejecting"
  | "saving" | "saved" | "import-failed" | "stopped-no-rows" | "stopped-by-recorder";

export type BarTone = "neutral" | "rec" | "warn" | "danger";

export interface CaptureBarView { tone: BarTone; lead: string; short?: string; detail?: string; name?: string; retry: boolean }

export interface PrimaryActionView { kind: "start" | "stop"; label: string; busy: boolean; disabledReason?: string }

export interface DriversAreaView { kind: "message" | "table"; message?: string; label?: string; frozen: boolean }

export interface LiveNotice { id: string; tone: NoticeTone; lead?: string; title?: string; text: string; live?: "alert" }

export type ResultAction = "show-in-sessions" | "open-in-analyse" | "add-from-recorder";

export interface ResultCardView {
  kind: Exclude<CaptureResult["kind"], "stopped-by-recorder">;
  tone: NoticeTone;
  heading: string;
  text: string;
  counters?: string;
  sessionId?: string;
  actions: ResultAction[];
}

export interface LiveState {
  id: LiveStateId;
  recording: boolean;
  setupLocked: boolean;
  bar: CaptureBarView;
  primary: PrimaryActionView;
  drivers: DriversAreaView;
  notices: LiveNotice[];
  captureLoss?: string;
  result?: ResultCardView;
}

export interface LiveStateInput {
  snapshot: RecorderSnapshot;
  summary: RecorderSummary;
  checks: readonly CheckResult[];
  setup: Pick<LiveSetup, "simulator" | "engine" | "sampleHz" | "name">;
  now: number;
}

export interface DetailItem { label: string; value: string }
export interface DetailGroup { title: string; items: DetailItem[]; notes: string[] }

export const liveCopy = {
  checking: checkCopy.checking,
  notReachable: checkCopy.notReachableShort,
  startIt: "Start it with npm start.",
  ready: checkCopy.ready,
  readyPackets: "Ready to record. Packets arriving.",
  portNotBound: "Port not bound",
  recording: "Recording",
  startingNative: "Starting native capture...",
  startingSampled: "Starting Sampled JSON recording...",
  start: "Start recording",
  starting: "Starting...",
  stop: "Stop and save",
  saving: "Saving...",
  stopUnreachable: "The recorder is not reachable.",
  stoppedByRecorder: "Stopped by the recorder",
  idleNote: "Decoded values appear after you start recording. Recording never starts by itself.",
  lastPreview: "From the last preview. Not current.",
  ended: "Recording ended. Values from the last preview.",
  noPreview: "No preview values reached this tab yet.",
  noRows: "No decoded rows yet.",
  packetsNoRows: "Packets arrive. No decoded rows yet.",
  nothingDecoded: "Nothing decoded. Stop, then change the engine or the game's UDP format.",
  nothingDecodedNativeF1: "Nothing decoded. Native capture accepts F1 24 packets only. Stop, then select Sampled JSON.",
  nothingDecodedLead: "Nothing decoded.",
  recorderMessage: "Recorder message:",
  fromLastRecording: "From the last recording",
  recovered: "An interrupted recording was recovered.",
  savedHeading: "Saved",
  importFailedHeading: "Saved on the recorder disk",
  noRowsHeading: "No rows saved",
  measurementAge: "Measurement age is unknown for sampled rows.",
  clockNote: "Ages show when this browser first saw a newer source timestamp. They are not network latency.",
  zeroDrops: "Zero drops does not prove a complete capture.",
  previewOnly: "Preview only. The recording is not affected.",
  nodeReceiver: "Node receiver (not this capture)",
  notRecording: "Not recording",
} as const;

export const resultActionLabels: Record<ResultAction, string> = {
  "show-in-sessions": "Show in Sessions",
  "open-in-analyse": "Open in Analyse",
  "add-from-recorder": "Add from recorder",
};

const infoMessages: readonly string[] = [liveCopy.recovered];

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function find(checks: readonly CheckResult[], id: CheckResult["id"]): CheckResult | undefined {
  return checks.find(check => check.id === id);
}

function activeStatus(snapshot: RecorderSnapshot): RecorderStatus | undefined {
  return snapshot.status?.recording ? snapshot.status : snapshot.lastCapture;
}

function displayName(name: string | null | undefined): string | undefined {
  const text = name?.trim();
  return text || undefined;
}

function countSince(value: number | undefined, start: number | undefined): number | undefined {
  return finite(value) && finite(start) && value >= start ? value - start : undefined;
}

export function sampledCounts(snapshot: RecorderSnapshot, capture: RecorderStatus): { packets?: number; rejected?: number } {
  const base = snapshot.receiverBaseline;
  if (!capture.simulator || !base || base.recordingId !== (capture.recordingId ?? null) || base.simulator !== capture.simulator) return {};
  const receiver = capture.receivers?.[capture.simulator];
  return { packets: countSince(receiver?.packets, base.packets), rejected: countSince(receiver?.rejected, base.rejected) };
}

export function packetsSinceStart(snapshot: RecorderSnapshot): number | undefined {
  const status = snapshot.status;
  if (!status?.recording || !status.simulator) return undefined;
  if (isNativeCapture(status, status.simulator)) return finite(status.counters?.received) ? status.counters.received : undefined;
  return sampledCounts(snapshot, status).packets;
}

function recordingStateId(input: LiveStateInput): LiveStateId {
  const { snapshot, checks } = input;
  const packets = find(checks, "packets");
  const valid = find(checks, "valid");
  const since = packetsSinceStart(snapshot);
  if (since === 0 || since === undefined && packets?.text === checkCopy.noPackets) return "recording-no-packets";
  if (valid?.state === "fail") return "rejecting";
  if ((snapshot.status?.sampleCount ?? 0) === 0) return "recording-no-rows";
  if (snapshot.previewRows > 0 && !snapshot.previewReady) return "metadata-only";
  const arriving = packets?.state === "ok" || packets?.text === checkCopy.measuring;
  const decoding = valid?.state === "ok" || valid?.state === "warn";
  return arriving && decoding ? "recording" : "recording-quiet";
}

function idleStateId(input: LiveStateInput): LiveStateId {
  const result = input.snapshot.result;
  if (result?.kind === "saved") return "saved";
  if (result?.kind === "import-failed") return "import-failed";
  if (result?.kind === "no-rows") return "stopped-no-rows";
  if (result?.kind === "stopped-by-recorder") return "stopped-by-recorder";
  return find(input.checks, "packets")?.state === "ok" ? "packets-idle" : "waiting";
}

export function liveStateId(input: LiveStateInput): LiveStateId {
  const { snapshot, summary } = input;
  if (snapshot.mode === "pages") return "pages";
  if (snapshot.pending === "stop") return "saving";
  if (snapshot.pending === "start") return "starting";
  if (summary.unreachableWhileRecording) return "disconnected-recording";
  if (!snapshot.reachable) return snapshot.checkedAt === undefined ? "checking" : "disconnected";
  if (summary.recording) return recordingStateId(input);
  return idleStateId(input);
}

function savingLead(snapshot: RecorderSnapshot): string {
  const status = activeStatus(snapshot);
  const name = displayName(status?.name);
  const what = name ? `Saving ${name}...` : "Saving the recording...";
  return status?.engine === "native" ? `${what} Native capture can take up to ${withUnit(60, "s")}.` : what;
}

function disconnectedRecordingLead(snapshot: RecorderSnapshot): string {
  const known = snapshot.lastKnownRecording;
  const at = known ? formatDateTime(new Date(known.at).toISOString()) : "Not received";
  const name = displayName(known?.name);
  return `${checkCopy.notReachableShort}. Last known at ${at}: ${name ? `recording ${name}` : "recording"}.`;
}

function idleBar(checks: readonly CheckResult[]): CaptureBarView {
  const port = find(checks, "port");
  if (port?.state === "fail") return { tone: "danger", lead: port.text, short: liveCopy.portNotBound, retry: false };
  return { tone: "neutral", lead: find(checks, "packets")?.state === "ok" ? liveCopy.readyPackets : liveCopy.ready, retry: false };
}

export function captureBar(id: LiveStateId, input: LiveStateInput): CaptureBarView {
  const { snapshot, checks, setup } = input;
  const recordingName = displayName(snapshot.status?.recording ? snapshot.status.name : undefined);
  switch (id) {
    case "pages":
      return { tone: "neutral", lead: checkCopy.pages, retry: false };
    case "checking":
      return { tone: "neutral", lead: liveCopy.checking, retry: false };
    case "disconnected":
      return snapshot.httpStatus === 503
        ? { tone: "danger", lead: checkCopy.shuttingDown, retry: true }
        : { tone: "danger", lead: liveCopy.notReachable, detail: liveCopy.startIt, retry: true };
    case "disconnected-recording":
      return { tone: "warn", lead: disconnectedRecordingLead(snapshot), short: checkCopy.notReachableShort, retry: true };
    case "starting":
      return { tone: "neutral", lead: setup.engine === "native" ? liveCopy.startingNative : liveCopy.startingSampled, retry: false };
    case "saving":
      return { tone: "neutral", lead: savingLead(snapshot), short: liveCopy.saving, retry: false };
    case "recording-no-packets":
    case "recording-no-rows":
    case "metadata-only":
    case "recording":
    case "recording-quiet":
    case "rejecting":
      return { tone: "rec", lead: liveCopy.recording, retry: false, ...(recordingName ? { name: recordingName } : {}) };
    case "stopped-by-recorder": {
      const result = snapshot.result;
      return result
        ? { tone: "warn", lead: captureResultText(result), short: liveCopy.stoppedByRecorder, retry: false }
        : { tone: "warn", lead: liveCopy.ready, retry: false };
    }
    default:
      return idleBar(checks);
  }
}

export function primaryAction(id: LiveStateId, input: LiveStateInput): PrimaryActionView {
  const { snapshot, setup } = input;
  if (id === "saving") return { kind: "stop", label: liveCopy.saving, busy: true };
  if (id === "starting") return { kind: "start", label: liveCopy.starting, busy: true };
  if (id === "disconnected-recording") return { kind: "stop", label: liveCopy.stop, busy: false, disabledReason: liveCopy.stopUnreachable };
  if (input.summary.recording) return { kind: "stop", label: liveCopy.stop, busy: false };
  const reason = startProblem(setup, {
    mode: snapshot.mode, checked: snapshot.checkedAt !== undefined, reachable: snapshot.reachable,
    listening: snapshot.status?.receivers?.[setup.simulator]?.listening, port: portFor(snapshot, setup.simulator),
    nativeAvailable: snapshot.status?.nativeAvailable, limits: snapshot.status?.limits,
  });
  return { kind: "start", label: liveCopy.start, busy: false, ...(reason ? { disabledReason: reason } : {}) };
}

function portFor(snapshot: RecorderSnapshot, simulator: Simulator): number | undefined {
  const port = snapshot.status?.ports?.[snapshot.status.recording && snapshot.status.simulator ? snapshot.status.simulator : simulator];
  return finite(port) ? port : undefined;
}

function rejectingMessage(snapshot: RecorderSnapshot, simulator: Simulator): string {
  if (isNativeCapture(snapshot.status, "f1")) return liveCopy.nothingDecodedNativeF1;
  const next = rejectedNextAction(simulator, portFor(snapshot, simulator));
  return next ? `${liveCopy.nothingDecodedLead} ${next}` : liveCopy.nothingDecoded;
}

export function driversArea(id: LiveStateId, input: LiveStateInput): DriversAreaView {
  const { snapshot, checks, setup } = input;
  const hasDrivers = snapshot.monitor.drivers.size > 0;
  const message = (text: string): DriversAreaView => ({ kind: "message", message: text, frozen: false });
  const table = (label?: string, frozen = false): DriversAreaView => ({ kind: "table", frozen, ...(label ? { label } : {}) });
  switch (id) {
    case "pages":
      return message(checkCopy.pages);
    case "disconnected":
      return hasDrivers ? table(liveCopy.lastPreview) : message(liveCopy.idleNote);
    case "disconnected-recording":
      return hasDrivers ? table(liveCopy.lastPreview) : message(liveCopy.noPreview);
    case "recording-no-packets": {
      const port = portFor(snapshot, setup.simulator);
      return message(port === undefined
        ? "Recording. No packets yet. Check that the game sends UDP to the recorder port."
        : `Recording. No packets yet. Check that the game sends UDP to port ${port}.`);
    }
    case "recording-no-rows":
      return message(find(checks, "packets")?.state === "ok" ? liveCopy.packetsNoRows : liveCopy.noRows);
    case "rejecting":
      return message(rejectingMessage(snapshot, snapshot.status?.simulator ?? setup.simulator));
    case "metadata-only":
    case "recording":
    case "recording-quiet":
      return hasDrivers ? table() : message(liveCopy.noPreview);
    case "saving":
      return hasDrivers ? table(liveCopy.ended, true) : message(liveCopy.noPreview);
    default:
      return hasDrivers ? table(liveCopy.ended) : message(liveCopy.idleNote);
  }
}

function recorderError(snapshot: RecorderSnapshot): string | undefined {
  return displayName(snapshot.status?.error);
}

function fromLastRecording(snapshot: RecorderSnapshot, error: string): boolean {
  if (snapshot.lastCapture?.error === error) return true;
  const result = snapshot.result;
  return result?.kind === "stopped-by-recorder" && result.error === error;
}

export function liveNotices(id: LiveStateId, input: LiveStateInput): LiveNotice[] {
  const { snapshot } = input;
  const notices: LiveNotice[] = [];
  if (snapshot.localError) notices.push({ id: "local-error", tone: "error", text: snapshot.localError, live: "alert" });
  const error = snapshot.reachable && id !== "pages" ? recorderError(snapshot) : undefined;
  if (!error) return notices;
  if (infoMessages.includes(error)) {
    notices.push({ id: "recorder-info", tone: "info", text: error });
    return notices;
  }
  const result = snapshot.result;
  if (id === "stopped-by-recorder" && result?.kind === "stopped-by-recorder" && result.error === error) return notices;
  if (snapshot.status?.recording) {
    notices.push({ id: "recorder-message", tone: id === "rejecting" ? "error" : "warn", lead: liveCopy.recorderMessage, text: error });
    return notices;
  }
  notices.push({
    id: "recorder-message", tone: "warn", lead: liveCopy.recorderMessage, text: error,
    ...(fromLastRecording(snapshot, error) ? { title: liveCopy.fromLastRecording } : {}),
  });
  return notices;
}

export function lastCountersText(snapshot: RecorderSnapshot): string | undefined {
  const capture = snapshot.lastCapture;
  if (!capture || capture.engine !== "native") return undefined;
  const counters = capture.counters ?? undefined;
  const parts = [
    finite(counters?.received) ? `${formatCount(counters.received)} ${counters.received === 1 ? "packet" : "packets"}` : undefined,
    finite(counters?.rejected) ? `${formatCount(counters.rejected)} rejected` : undefined,
    finite(counters?.dropped) ? `${formatCount(counters.dropped)} dropped` : undefined,
  ].filter((part): part is string => part !== undefined);
  return parts.length ? `Last counters seen in this tab: ${parts.join(", ")}.` : undefined;
}

export function resultCard(snapshot: RecorderSnapshot): ResultCardView | undefined {
  const result = snapshot.result;
  if (!result || result.kind === "stopped-by-recorder" || snapshot.pending || snapshot.status?.recording) return undefined;
  const counters = lastCountersText(snapshot);
  const base = { text: captureResultText(result), ...(counters ? { counters } : {}) };
  switch (result.kind) {
    case "saved":
      return { ...base, kind: "saved", tone: "ok", heading: liveCopy.savedHeading, sessionId: result.id, actions: ["show-in-sessions", "open-in-analyse"] };
    case "import-failed":
      return { ...base, kind: "import-failed", tone: "warn", heading: liveCopy.importFailedHeading, sessionId: result.id, actions: ["add-from-recorder"] };
    case "no-rows":
      return { ...base, kind: "no-rows", tone: "warn", heading: liveCopy.noRowsHeading, actions: [] };
  }
}

export function withoutRepeat<T extends { text: string }>(headline: T, checks: readonly CheckResult[]): T {
  const prefix = `${checkCopy.ready}. `;
  const detail = headline.text.startsWith(prefix) ? headline.text.slice(prefix.length) : undefined;
  return checks.some(check => detail === check.text || detail === `${check.text}.`) ? { ...headline, text: checkCopy.ready } : headline;
}

export function liveState(input: LiveStateInput): LiveState {
  const id = liveStateId(input);
  const loss = captureLoss(input.snapshot);
  const result = resultCard(input.snapshot);
  const pending = input.snapshot.pending !== "";
  return {
    id,
    recording: input.summary.recording,
    setupLocked: input.summary.recording || pending || id === "disconnected-recording",
    bar: captureBar(id, input),
    primary: primaryAction(id, input),
    drivers: driversArea(id, input),
    notices: liveNotices(id, input),
    ...(loss ? { captureLoss: captureLossText(loss) } : {}),
    ...(result ? { result } : {}),
  };
}

export function captureSummary(snapshot: RecorderSnapshot, setup: Pick<LiveSetup, "simulator" | "engine" | "scope" | "sampleHz">): string[] {
  const status = snapshot.status;
  if (status?.recording && status.simulator) {
    return [
      gameName(status.simulator),
      ...(status.engine ? [engineLabel(status.engine, status.sampleHz)] : []),
      ...(status.scope ? [scopeLabel(status.scope)] : []),
      countWithNoun(status.sampleCount, "row"),
      setupCopy.locked,
    ];
  }
  const port = status?.ports?.[setup.simulator];
  return [
    gameName(setup.simulator),
    engineLabel(setup.engine, setup.engine === "javascript" ? parseSampleHz(setup.sampleHz) : undefined),
    scopeLabel(setup.scope),
    portText(finite(port) ? port : undefined),
  ];
}

function count(value: number | undefined): string {
  return finite(value) ? formatCount(value) : "Not received";
}

function rateText(value: number): string {
  return `${new Intl.NumberFormat(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)}/s`;
}

export interface TimingInput { snapshot: RecorderSnapshot; simulator: Simulator; now: number; previewWindow: number }

export function timingDetails({ snapshot, simulator, now, previewWindow }: TimingInput): DetailGroup[] {
  const status = snapshot.status;
  const capture = activeStatus(snapshot);
  const limits = status?.limits;
  const native = capture?.engine === "native";
  const nativeNote = nativeEngineNote(status?.nativeAvailable);
  const captureItems: DetailItem[] = capture?.engine ? [
    { label: "Engine", value: engineLabel(capture.engine, capture.sampleHz) },
    { label: "Capture rate", value: native ? "Source rate" : capture.sampleHz ? `${formatCount(capture.sampleHz)} per second per driver` : "Not received" },
    ...(capture.scope ? [{ label: "Drivers", value: scopeLabel(capture.scope) }] : []),
  ] : [{ label: "Engine", value: liveCopy.notRecording }];
  const limitItems: DetailItem[] = limits ? [
    { label: "Sampled JSON row limit", value: formatCount(limits.maxRows) },
    { label: "Sampled JSON size limit", value: formatBytes(limits.maxBytes) },
    { label: "Sampled JSON rate", value: `${formatCount(limits.minSampleHz)} to ${formatCount(limits.maxSampleHz)} per second` },
  ] : [];
  const game: Simulator = capture?.simulator ?? simulator;
  const receiver = status?.receivers?.[game];
  const counters = capture?.counters ?? undefined;
  const sampled = capture && !native ? sampledCounts(snapshot, capture) : {};
  const counterItems: DetailItem[] = native ? [
    { label: "Received", value: count(counters?.received) },
    { label: "Rejected", value: count(counters?.rejected) },
    { label: "Dropped", value: count(counters?.dropped) },
    { label: "Rows", value: count(counters?.rows) },
    { label: "Preview dropped", value: count(counters?.previewDropped) },
  ] : [
    { label: "Rows", value: capture ? count(capture.sampleCount) : "Not received" },
    ...(capture ? [
      { label: "Packets in the recording", value: count(sampled.packets) },
      { label: "Rejected in the recording", value: count(sampled.rejected) },
    ] : []),
    { label: "Packets since the recorder started", value: count(receiver?.packets) },
    { label: "Rejected since the recorder started", value: count(receiver?.rejected) },
  ];
  const nodeItems: DetailItem[] = native && status?.recording ? [
    { label: `${liveCopy.nodeReceiver}: packets`, value: count(receiver?.packets) },
    { label: `${liveCopy.nodeReceiver}: rejected`, value: count(receiver?.rejected) },
  ] : [];
  const monitor = snapshot.monitor;
  const traffic = snapshot.packets ?? snapshot.packetsBySimulator[game];
  return [
    { title: "Capture", items: [...captureItems, ...limitItems], notes: nativeNote ? [nativeNote] : [] },
    { title: "Counters", items: [...counterItems, ...nodeItems], notes: native ? [liveCopy.previewOnly, liveCopy.zeroDrops] : [] },
    {
      title: "Preview",
      items: [
        { label: "Preview rows received in this tab", value: formatCount(monitor.rows) },
        { label: "Last preview batch", value: monitor.lastBatchAt === undefined ? "Not received" : `${formatAge(now - monitor.lastBatchAt)} ago` },
      ],
      notes: [`Preview window: latest ${formatCount(previewWindow)} rows.`, `${formatCount(driverLimit)} driver identities at most.`],
    },
    {
      title: "Clock",
      items: [
        { label: "Observed packet rate", value: finite(traffic?.rate) ? rateText(traffic.rate) : "Not measured yet" },
        { label: "Counter window", value: finite(traffic?.window) ? withUnit(new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(traffic.window / 1000), "s") : "Not measured yet" },
      ],
      notes: [liveCopy.clockNote, ...(capture?.engine === "javascript" ? [liveCopy.measurementAge] : [])],
    },
  ];
}
