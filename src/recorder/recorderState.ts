import { emptyMonitor, observeTraffic } from "../components/Canvas/Recorder/monitor.ts";
import { packetCount, packetTime, packetTrafficKey, simulators } from "./receiverChecks.ts";
import type { ReceiverBaseline, RecorderSnapshot, RecorderStatus, Simulator } from "./types";

export interface StatusReduction { patch: Partial<RecorderSnapshot>; resetPreview: boolean }

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function initialSnapshot(mode: RecorderSnapshot["mode"]): RecorderSnapshot {
  return {
    mode, reachable: false, streamOpen: false, packetsBySimulator: {},
    pending: "", monitor: emptyMonitor(), previewRows: 0, previewReady: false,
  };
}

export function startedNewRecording(value: RecorderStatus, previous: RecorderStatus | undefined): boolean {
  if (!value.recording) return false;
  if (!previous?.recording || value.simulator !== previous.simulator) return true;
  if (value.recordingId && previous.recordingId && value.recordingId !== previous.recordingId) return true;
  return !value.recordingId && value.sampleCount < previous.sampleCount;
}

function rowsRoseAt(value: RecorderStatus, previous: RecorderStatus | undefined, started: boolean, at: number): number | undefined {
  if (!started && previous) return value.sampleCount > previous.sampleCount ? at : undefined;
  const reported = Date.parse(value.lastSampleAt ?? "");
  return value.sampleCount > 0 && Number.isFinite(reported) ? Math.min(reported, at) : undefined;
}

function receiverBaseline(value: RecorderStatus, previous: RecorderStatus | undefined): ReceiverBaseline | undefined {
  if (value.engine !== "javascript" || !value.simulator || previous?.recording !== false) return undefined;
  const simulator: Simulator = value.simulator;
  const packets = value.receivers?.[simulator]?.packets;
  const rejected = previous.receivers?.[simulator]?.rejected;
  return {
    recordingId: value.recordingId ?? null, simulator,
    ...(finite(packets) ? { packets } : {}), ...(finite(rejected) ? { rejected } : {}),
  };
}

export function reduceStatus(snapshot: RecorderSnapshot, value: RecorderStatus, at: number, handled: (id: string) => boolean): StatusReduction {
  const previous = snapshot.status;
  if (value.recording && previous?.recording && value.recordingId && value.recordingId === previous.recordingId
    && value.sampleCount < previous.sampleCount) return { patch: { statusAt: at }, resetPreview: false };
  const started = startedNewRecording(value, previous);
  const patch: Partial<RecorderSnapshot> = {};
  if (started) {
    Object.assign(patch, {
      monitor: emptyMonitor(), previewRows: 0, previewReady: false, lastCapture: undefined, result: undefined,
      receiverBaseline: receiverBaseline(value, previous),
    });
  }
  if (!value.recording && previous?.recording) {
    patch.lastCapture = previous;
    const id = previous.recordingId;
    if (snapshot.pending !== "stop" && !(id && handled(id))) patch.result = { kind: "stopped-by-recorder", error: value.error };
  }
  const packetsBySimulator = { ...snapshot.packetsBySimulator };
  for (const simulator of simulators) {
    packetsBySimulator[simulator] = observeTraffic(packetsBySimulator[simulator], packetTrafficKey(value, simulator),
      packetCount(value, simulator), at, Date.parse(packetTime(value, simulator) ?? ""));
  }
  const capture = "lastCapture" in patch ? patch.lastCapture : snapshot.lastCapture;
  const active = value.recording && value.simulator ? value.simulator : capture?.simulator ?? undefined;
  Object.assign(patch, {
    status: value, statusAt: at, packetsBySimulator, packets: active ? packetsBySimulator[active] : undefined,
    lastKnownRecording: value.recording ? { name: value.name, at } : undefined,
  });
  if (value.recording) {
    const key = `rows:${value.recordingId ?? ""}:${value.simulator ?? ""}`;
    patch.rows = observeTraffic(started ? undefined : snapshot.rows, key, value.sampleCount, at, rowsRoseAt(value, previous, started, at));
  }
  return { patch, resetPreview: started };
}
