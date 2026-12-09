import { hasDrivingData, mergeMonitor, validMonitorRow } from "../components/Canvas/Recorder/monitor";
import type { TelemetryRow } from "../telemetry/data";
import type { NativeParquetDescriptor } from "../telemetry/parquet";
import { markSaved, refreshLibrary } from "../library/libraryStore";
import { browserOnly } from "../runtime";
import * as api from "./recorderApi";
import { initialSnapshot, reduceStatus } from "./recorderState";
import type { CaptureResult, RecorderSessionSummary, RecorderSnapshot, RecorderStatus, StartConfig } from "./types";

export const previewRowLimit = 3000;
export const pollIntervalMs = 5000;
export const sampleBatchLimit = 512;

type Saved = Extract<CaptureResult, { kind: "saved" }>;

const copy = {
  invalidStatus: "The recorder sent an invalid status. Reconnect it before recording.",
  invalidBatch: "The recorder sent an invalid sample batch.",
  invalidSession: "The recorder sent invalid session metadata. Use Add from recorder in Sessions to retry.",
  startFailed: "Could not start recording.",
  stopFailed: "Could not stop recording. Check the recorder status.",
  saveFailed: "Could not add the recording to this browser.",
} as const;

let snapshot: RecorderSnapshot = initialSnapshot(browserOnly ? "pages" : "local");
let preview: TelemetryRow[] = [];
let streamStatusAt = Number.NEGATIVE_INFINITY;
let polling = false;
let users = 0;
let pollTimer: ReturnType<typeof setInterval> | undefined;
let events: EventSource | undefined;
const listeners = new Set<() => void>();
const inflight = new Map<string, Promise<Saved>>();
const savedIds = new Map<string, Saved>();
const failedIds = new Set<string>();

function update(patch: Partial<RecorderSnapshot>): void {
  if (!Object.keys(patch).length) return;
  snapshot = { ...snapshot, ...patch };
  listeners.forEach(listener => listener());
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function errorText(failure: unknown, fallback: string): string {
  return failure instanceof Error && failure.message ? failure.message : fallback;
}

export function subscribeRecorder(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getRecorderSnapshot(): RecorderSnapshot {
  return snapshot;
}

export function getPreviewRows(): readonly TelemetryRow[] {
  return preview;
}

function applyStatus(value: RecorderStatus, at: number): Partial<RecorderSnapshot> {
  const { patch, resetPreview } = reduceStatus(snapshot, value, at, id => savedIds.has(id) || failedIds.has(id));
  if (resetPreview) preview = [];
  return patch;
}

async function poll(): Promise<void> {
  if (polling || browserOnly) return;
  polling = true;
  const requestedAt = Date.now();
  try {
    const value = await api.getStatus();
    const at = Date.now();
    update({ ...(streamStatusAt > requestedAt ? {} : applyStatus(value, at)), reachable: true, httpStatus: 200, checkedAt: at });
    if (users > 0 && !events) openStream();
  } catch (failure) {
    update({ reachable: false, httpStatus: failure instanceof api.RecorderRequestError ? failure.status : undefined, checkedAt: Date.now() });
  } finally {
    polling = false;
  }
}

function receiveStatus(data: string): void {
  try {
    const value = api.parseStatus(JSON.parse(data));
    const at = Date.now();
    streamStatusAt = at;
    update({ ...applyStatus(value, at), streamOpen: true });
  } catch {
    update({ streamOpen: false, localError: copy.invalidStatus });
  }
}

function sampleSimulator(rows: Array<Record<string, unknown>>): string {
  const value = rows.find(row => typeof row.simulator === "string")?.simulator;
  return typeof value === "string" ? value : "";
}

function receiveSamples(data: string): void {
  let rows: unknown;
  try { rows = JSON.parse(data); }
  catch { update({ localError: copy.invalidBatch }); return; }
  if (!Array.isArray(rows) || rows.length > sampleBatchLimit) { update({ localError: copy.invalidBatch }); return; }
  const accepted = rows.filter(validMonitorRow);
  if (!accepted.length) return;
  const status = snapshot.status;
  const before = snapshot.monitor.sourceSession;
  const monitor = mergeMonitor(snapshot.monitor, accepted, Date.now(), status?.simulator ?? sampleSimulator(accepted), status?.engine === "native");
  if (before !== undefined && before !== monitor.sourceSession) preview = [];
  const matching = accepted.filter(row => typeof row.sessionId !== "string" || row.sessionId === monitor.sourceSession);
  preview = [...preview, ...matching as TelemetryRow[]].slice(-previewRowLimit);
  update({ monitor, previewRows: preview.length, previewReady: hasDrivingData(preview) });
}

function receiveSession(data: string): void {
  let summary: unknown;
  try { summary = JSON.parse(data); }
  catch { summary = undefined; }
  if (!record(summary) || typeof summary.id !== "string" || !summary.id) { update({ localError: copy.invalidSession }); return; }
  handOff(summary.id, true, true).catch(() => undefined);
}

function openStream(): void {
  const source = new EventSource("/api/events");
  events = source;
  source.addEventListener("status", event => receiveStatus(event.data));
  source.addEventListener("sample", event => receiveSamples(event.data));
  source.addEventListener("session", event => receiveSession(event.data));
  source.onerror = () => {
    update({ streamOpen: false });
    if (source.readyState === EventSource.CLOSED && events === source) events = undefined;
  };
}

function closeStream(): void {
  events?.close();
  events = undefined;
  update({ streamOpen: false });
}

function announceSaved(id: string): void {
  markSaved(id);
  void refreshLibrary();
}

async function importRecorderSession(id: string): Promise<Saved> {
  const document = await api.getRecorderSession(id);
  if (record(document) && document.storage === "parquet") {
    const { importNativeParquet } = await import("../telemetry/parquetClient");
    const recording = await importNativeParquet(document as unknown as NativeParquetDescriptor);
    announceSaved(recording.index.id);
    return { kind: "saved", id: recording.index.id, name: recording.index.name, rows: recording.index.rowCount, engine: "native", storage: "recorder-reference" };
  }
  const [{ normalizeSession }, { saveSession }] = await Promise.all([import("../telemetry/data"), import("../telemetry/library")]);
  const local = normalizeSession(document);
  await saveSession(local.document);
  announceSaved(local.document.id);
  return { kind: "saved", id: local.document.id, name: local.document.name, rows: local.rows.length, engine: "javascript", storage: "browser-copy" };
}

function handOff(id: string, report: boolean, reuseSaved: boolean): Promise<Saved> {
  const known = reuseSaved ? savedIds.get(id) : undefined;
  if (known) {
    if (report) update({ result: known });
    return Promise.resolve(known);
  }
  let operation = inflight.get(id);
  if (!operation) {
    operation = importRecorderSession(id).finally(() => inflight.delete(id));
    inflight.set(id, operation);
  }
  return operation.then(saved => {
    savedIds.set(id, saved); failedIds.delete(id);
    if (report) update({ result: saved });
    return saved;
  }, failure => {
    failedIds.add(id);
    if (report) update({ result: { kind: "import-failed", id, reason: errorText(failure, copy.saveFailed) } });
    throw failure;
  });
}

export function connectRecorder(): () => void {
  if (browserOnly) return () => undefined;
  users += 1;
  if (users === 1) {
    void poll();
    pollTimer = setInterval(() => { void poll(); }, pollIntervalMs);
    openStream();
  }
  return () => {
    users -= 1;
    if (users > 0) return;
    if (pollTimer !== undefined) clearInterval(pollTimer);
    pollTimer = undefined;
    closeStream();
  };
}

export async function startRecorder(config: StartConfig): Promise<void> {
  if (browserOnly || snapshot.pending) return;
  update({ pending: "start", localError: undefined });
  try {
    update(applyStatus(await api.startRecording(config), Date.now()));
  } catch (failure) {
    update({ localError: errorText(failure, copy.startFailed) });
  } finally {
    update({ pending: "" });
  }
}

function noRows(capture: RecorderStatus): CaptureResult {
  const native = capture.engine === "native";
  return {
    kind: "no-rows", engine: native ? "native" : "javascript",
    ...(native && typeof capture.counters?.received === "number" ? { received: capture.counters.received } : {}),
    ...(native && typeof capture.counters?.rejected === "number" ? { rejected: capture.counters.rejected } : {}),
  };
}

export async function stopRecorder(): Promise<void> {
  if (browserOnly || snapshot.pending) return;
  const wasRecording = snapshot.status?.recording === true;
  update({ pending: "stop", localError: undefined });
  try {
    const response = await api.stopRecording();
    update(applyStatus(response.status, Date.now()));
    if (response.session) await handOff(response.session.id, true, true).catch(() => undefined);
    else if (wasRecording && snapshot.lastCapture) update({ result: noRows(snapshot.lastCapture) });
  } catch (failure) {
    update({ localError: errorText(failure, copy.stopFailed) });
  } finally {
    update({ pending: "" });
  }
}

export function retryRecorder(): void {
  if (browserOnly) return;
  void poll();
  if (users > 0 && events?.readyState !== EventSource.OPEN) {
    closeStream();
    openStream();
  }
}

export async function addRecorderSession(id: string): Promise<void> {
  if (browserOnly) throw new api.RecorderRequestError("Recorder requests need the local RaceHub app.");
  const result = snapshot.result;
  await handOff(id, result?.kind === "import-failed" && result.id === id, false);
}

export function listRecorderSessions(): Promise<RecorderSessionSummary[]> {
  return api.listRecorderSessions();
}
