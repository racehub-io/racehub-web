import { countWithNoun, engineLabel, formatAge, formatCount, withUnit } from "../app/format.ts";
import type { Traffic } from "../components/Canvas/Recorder/monitor";
import type { RecorderSnapshot, RecorderStatus, Simulator } from "./types";

export type CheckId = "reachable" | "stream" | "port" | "packets" | "valid" | "recording";
export type CheckState = "ok" | "neutral" | "warn" | "fail" | "rec" | "not-checked" | "unknown";
export interface CheckResult { id: CheckId; state: CheckState; text: string; nextAction?: string; proof: string[] }

export const simulators: readonly Simulator[] = ["f1", "iracing", "rfactor2"];
export const quietAfterMs = 10_000;

export const checkCopy = {
  checking: "Checking...",
  reachable: "Recorder reachable",
  notReachable: "Recorder not reachable. Start it with npm start in the racehub-web folder.",
  notReachableShort: "Recorder not reachable",
  shuttingDown: "The recorder is shutting down.",
  retry: "Retry now",
  unknown: "Unknown while the recorder is not reachable.",
  pages: "Needs the local RaceHub app. A hosted page cannot receive game UDP.",
  streamOk: "Live updates connected",
  streamWarn: "Live updates not connected. Status refreshes every 5\u00a0s.",
  portUnknown: "Port state not reported",
  packetsUnknown: "Packet count not reported",
  noPackets: "No packets yet. Check the game's UDP output and port.",
  measuring: "Measuring rate...",
  notChecked: "Checked only while recording. Idle packets are counted, not decoded.",
  noRows: "No rows decoded yet.",
  waitingForCar: "Waiting for your car. 'Your car only' drops rows until the game names your car.",
  metadataOnly: "Metadata only so far. Session and lap packets arrived. Driving values appear when the game sends them.",
  nativeF1Rejected: "Native capture accepts F1 24 packets only. Sampled JSON reads other F1 years. Only F1 24 and F1 25 have replay checks.",
  rejectedNext: "Stop, then change the engine or the game's UDP format.",
  notRecording: "Not recording",
  starting: "Starting... Native start can take up to 15\u00a0s.",
  saving: "Saving... Native stop can take up to 60\u00a0s.",
  saved: "Saved",
  allPass: "All checks pass",
  ready: "Ready to record",
  recordingRejected: "Recording. All packets rejected.",
} as const;

export const portFlags: Readonly<Record<Simulator, string>> = { f1: "--f1-port", iracing: "--iracing-port", rfactor2: "--rfactor2-port" };

const checkNames: Readonly<Record<CheckId, string>> = {
  reachable: "Recorder", stream: "Live updates", port: "Port", packets: "Packets", valid: "Valid telemetry", recording: "Recording",
};

export function checkName(id: CheckId): string {
  return checkNames[id];
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function rateText(value: number): string {
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
}

function countOf(value: number | undefined): string {
  return finite(value) ? formatCount(value) : "Not received";
}

function wholeSeconds(ms: number): string {
  return withUnit(formatCount(Math.max(0, Math.floor(ms / 1000))), "s");
}

function sentence(text: string): string {
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

function firstSentence(text: string): string {
  return /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;
}

function field(name: string, value: unknown): string {
  return `${name}: ${value === undefined ? "not reported" : String(value)}`;
}

export function rejectedNextAction(simulator: Simulator, port: number | undefined): string | undefined {
  const target = port === undefined ? "the recorder port" : `port ${port}`;
  if (simulator === "iracing") {
    return `Packets reach ${target}, but none is a RaceHub bridge packet. Check that only the racehub-iracing-udp bridge sends to this port.`;
  }
  if (simulator === "rfactor2") {
    return `Packets reach ${target}, but none is a broadcaster packet. Check that only the rfactor2-udp-broadcaster plug-in sends to this port, with telemetry and scoring enabled.`;
  }
  return undefined;
}

export function isNativeCapture(status: RecorderStatus | undefined, simulator: Simulator): boolean {
  return status?.recording === true && status.engine === "native" && status.simulator === simulator;
}

export function packetTrafficKey(status: RecorderStatus | undefined, simulator: Simulator): string {
  return isNativeCapture(status, simulator) ? `native:${status?.recordingId || ""}:${simulator}` : `socket:${simulator}`;
}

export function packetCount(status: RecorderStatus | undefined, simulator: Simulator): number | undefined {
  return finiteCount(isNativeCapture(status, simulator) ? status?.counters?.received : status?.receivers?.[simulator]?.packets);
}

export function packetTime(status: RecorderStatus | undefined, simulator: Simulator): string | undefined {
  const value = isNativeCapture(status, simulator) ? status?.lastPacketAt : status?.receivers?.[simulator]?.lastPacketAt;
  return typeof value === "string" ? value : undefined;
}

function packetTraffic(snapshot: RecorderSnapshot, status: RecorderStatus, simulator: Simulator): Traffic | undefined {
  const traffic = snapshot.packetsBySimulator[simulator];
  return traffic?.key === packetTrafficKey(status, simulator) ? traffic : undefined;
}

function reachableCheck(snapshot: RecorderSnapshot): CheckResult {
  const status = snapshot.status;
  if (snapshot.reachable && status) {
    return { id: "reachable", state: "ok", text: checkCopy.reachable,
      proof: [field("GET /api/status", snapshot.httpStatus ?? 200), field("recording", status.recording), field("sampleCount", status.sampleCount)] };
  }
  if (snapshot.checkedAt === undefined) {
    return { id: "reachable", state: "unknown", text: checkCopy.checking, proof: ["GET /api/status: waiting for the first answer"] };
  }
  const proof = [snapshot.httpStatus === undefined ? "GET /api/status: no valid answer within 5\u00a0s" : field("GET /api/status", snapshot.httpStatus)];
  if (snapshot.httpStatus === 503) return { id: "reachable", state: "fail", text: checkCopy.shuttingDown, nextAction: checkCopy.retry, proof };
  return { id: "reachable", state: "fail", text: checkCopy.notReachable, nextAction: checkCopy.retry, proof };
}

function unknownChecks(snapshot: RecorderSnapshot): CheckResult[] {
  const text = snapshot.checkedAt === undefined ? checkCopy.checking : checkCopy.unknown;
  const proof = ["Needs a reachable recorder"];
  return [
    { id: "stream", state: "unknown", text, proof },
    { id: "port", state: "unknown", text: checkCopy.portUnknown, proof },
    { id: "packets", state: "unknown", text, proof },
    { id: "valid", state: "unknown", text, proof },
    { id: "recording", state: "unknown", text, proof },
  ];
}

function streamCheck(snapshot: RecorderSnapshot): CheckResult {
  return snapshot.streamOpen
    ? { id: "stream", state: "ok", text: checkCopy.streamOk, proof: ["EventSource /api/events: open, status events parse"] }
    : { id: "stream", state: "warn", text: checkCopy.streamWarn, proof: ["EventSource /api/events: not open"] };
}

function portCheck(snapshot: RecorderSnapshot, status: RecorderStatus, simulator: Simulator): CheckResult {
  const listening = status.receivers?.[simulator]?.listening;
  const port = status.ports?.[simulator];
  const name = finite(port) ? `Port ${port}` : "Port";
  const proof = [field(`receivers.${simulator}.listening`, listening), field(`ports.${simulator}`, finite(port) ? port : undefined)];
  if (listening === true) return { id: "port", state: "ok", text: `${name} listening`, proof };
  if (listening === false && snapshot.pending === "start") {
    return { id: "port", state: "neutral", text: `${name}: waiting for native capture to bind it.`, proof };
  }
  if (listening === false) {
    return { id: "port", state: "fail", proof,
      text: `${name} is not bound. Another program can hold it. Close it, or restart the recorder with ${portFlags[simulator]}.` };
  }
  return { id: "port", state: "unknown", text: checkCopy.portUnknown, proof };
}

function packetsCheck(snapshot: RecorderSnapshot, status: RecorderStatus, simulator: Simulator, now: number): CheckResult {
  const native = isNativeCapture(status, simulator);
  const count = packetCount(status, simulator);
  const proof = native
    ? [field("counters.received", count), field("lastPacketAt", status.lastPacketAt ?? null)]
    : [field(`receivers.${simulator}.packets`, count), field(`receivers.${simulator}.lastPacketAt`, status.receivers?.[simulator]?.lastPacketAt ?? null)];
  if (count === undefined) return { id: "packets", state: "unknown", text: checkCopy.packetsUnknown, proof };
  if (count === 0) return { id: "packets", state: "neutral", text: checkCopy.noPackets, proof };
  const traffic = packetTraffic(snapshot, status, simulator);
  const changedAt = traffic?.changedAt;
  if (changedAt === undefined) return { id: "packets", state: "neutral", text: checkCopy.measuring, proof };
  const since = now - changedAt;
  if (since > quietAfterMs) {
    return { id: "packets", state: "neutral", proof, text: `No new packets for ${wholeSeconds(since)}. The game can be paused or in a menu.` };
  }
  if (!traffic || !finite(traffic.rate)) return { id: "packets", state: "neutral", text: checkCopy.measuring, proof };
  if (traffic.rate > 0) {
    return { id: "packets", state: "ok", proof, text: `Arriving - ${rateText(traffic.rate)}/s - last ${formatAge(since)} ago` };
  }
  return { id: "packets", state: "neutral", proof, text: `Quiet - last packet ${formatAge(since)} ago` };
}

interface DecodeCounts { received?: number; rejected?: number; proof: string[] }

function finiteCount(value: unknown): number | undefined {
  return finite(value) ? value : undefined;
}

function countSince(value: number | undefined, start: number | undefined): number | undefined {
  return finite(value) && finite(start) && value >= start ? value - start : undefined;
}

function decodeCounts(snapshot: RecorderSnapshot, status: RecorderStatus, simulator: Simulator): DecodeCounts {
  if (status.engine === "native") {
    const counters = status.counters ?? undefined;
    return { received: finiteCount(counters?.received), rejected: finiteCount(counters?.rejected),
      proof: [field("counters.rows", counters?.rows), field("counters.received", counters?.received), field("counters.rejected", counters?.rejected), field("error", status.error)] };
  }
  const receiver = status.receivers?.[simulator];
  const proof = [field("sampleCount", status.sampleCount), field(`receivers.${simulator}.packets`, receiver?.packets),
    field(`receivers.${simulator}.rejected`, receiver?.rejected), field(`receivers.${simulator}.playerAvailable`, receiver?.playerAvailable)];
  const base = snapshot.receiverBaseline;
  if (!base || base.recordingId !== (status.recordingId ?? null) || base.simulator !== simulator) {
    return { proof: [...proof, `receivers.${simulator} at the start of this recording: not observed in this tab`] };
  }
  return {
    received: countSince(receiver?.packets, base.packets), rejected: countSince(receiver?.rejected, base.rejected),
    proof: [...proof, field(`receivers.${simulator}.packets at the start`, base.packets), field(`receivers.${simulator}.rejected at the start`, base.rejected)],
  };
}

function validCheck(snapshot: RecorderSnapshot, status: RecorderStatus, simulator: Simulator, now: number): CheckResult {
  if (!status.recording || status.simulator !== simulator) {
    return { id: "valid", state: "not-checked", text: checkCopy.notChecked, proof: [field("recording", status.recording)] };
  }
  const native = status.engine === "native";
  const receiver = status.receivers?.[simulator];
  const { received, rejected, proof } = decodeCounts(snapshot, status, simulator);
  const rows = status.sampleCount;
  if (finite(rejected) && rejected > 0) {
    if (rows === 0 && (!finite(received) || rejected >= received)) {
      const message = status.error ? ` Recorder message: ${status.error}` : "";
      return { id: "valid", state: "fail", proof,
        text: `All packets rejected - ${formatCount(rejected)} of ${countOf(received)}.${message}`,
        nextAction: native && simulator === "f1" ? checkCopy.nativeF1Rejected : rejectedNextAction(simulator, finiteCount(status.ports?.[simulator])) ?? checkCopy.rejectedNext };
    }
    return { id: "valid", state: "warn", proof, text: `Partly rejected - ${formatCount(rejected)} of ${countOf(received)} packets.` };
  }
  if (!native && status.scope === "player" && receiver?.playerAvailable === false) {
    return { id: "valid", state: "warn", text: checkCopy.waitingForCar, proof };
  }
  if (rows === 0) return { id: "valid", state: "neutral", text: checkCopy.noRows, proof };
  if (snapshot.previewRows > 0 && !snapshot.previewReady) return { id: "valid", state: "warn", text: checkCopy.metadataOnly, proof };
  const roseAt = snapshot.rows?.changedAt;
  if (roseAt !== undefined && now - roseAt <= quietAfterMs) {
    const rejectedText = finite(rejected) ? ` - ${formatCount(rejected)} rejected` : "";
    return { id: "valid", state: "ok", proof, text: `Decoding - ${countWithNoun(rows, "row")} decoded${rejectedText}` };
  }
  const quiet = roseAt === undefined ? "" : ` None new for ${wholeSeconds(now - roseAt)}.`;
  return { id: "valid", state: "neutral", proof, text: `${countWithNoun(rows, "row")} decoded.${quiet}` };
}

function recordingCheck(snapshot: RecorderSnapshot, status: RecorderStatus): CheckResult {
  const proof = [field("recording", status.recording), field("engine", status.engine ?? null),
    status.engine === "native" ? field("captureRate", status.captureRate) : field("sampleHz", status.sampleHz)];
  if (snapshot.pending === "start") return { id: "recording", state: "neutral", text: checkCopy.starting, proof };
  if (snapshot.pending === "stop") return { id: "recording", state: "neutral", text: checkCopy.saving, proof };
  if (status.recording) {
    return { id: "recording", state: "rec", proof, text: status.engine ? `Recording - ${engineLabel(status.engine, status.sampleHz)}` : "Recording" };
  }
  const result = snapshot.result;
  if (result?.kind === "saved") return { id: "recording", state: "ok", text: checkCopy.saved, proof };
  if (result?.kind === "stopped-by-recorder") {
    return { id: "recording", state: "warn", proof, text: `Stopped by the recorder: ${result.error || "no reason reported"}` };
  }
  return { id: "recording", state: "neutral", text: checkCopy.notRecording, proof };
}

export function receiverChecks(snapshot: RecorderSnapshot, simulator: Simulator, now: number): CheckResult[] {
  if (snapshot.mode === "pages") {
    return (["reachable", "stream", "port", "packets", "valid", "recording"] as const)
      .map((id): CheckResult => ({ id, state: "not-checked", text: checkCopy.pages, proof: [] }));
  }
  const reachable = reachableCheck(snapshot);
  const status = snapshot.status;
  if (reachable.state !== "ok" || !status) return [reachable, ...unknownChecks(snapshot)];
  const game = status.recording && status.simulator ? status.simulator : simulator;
  return [
    reachable,
    streamCheck(snapshot),
    portCheck(snapshot, status, game),
    packetsCheck(snapshot, status, game, now),
    validCheck(snapshot, status, game, now),
    recordingCheck(snapshot, status),
  ];
}

export function receiverHeadline(checks: CheckResult[], recording: boolean): { state: CheckState; text: string } {
  const find = (id: CheckId) => checks.find(check => check.id === id);
  const reachable = find("reachable");
  if (!reachable || reachable.state === "unknown") return { state: "unknown", text: checkCopy.checking };
  if (reachable.state === "not-checked") return { state: "not-checked", text: reachable.text };
  if (reachable.state !== "ok") {
    return { state: "fail", text: reachable.text === checkCopy.shuttingDown ? checkCopy.shuttingDown : checkCopy.notReachableShort };
  }
  const core = (["stream", "port", "packets", "valid"] as const).map(find);
  const fifth = find("recording");
  const first = core.find(check => !check || check.state !== "ok");
  if (recording) {
    if (!first && fifth?.state === "rec") return { state: "ok", text: checkCopy.allPass };
    if (find("valid")?.state === "fail") return { state: "fail", text: checkCopy.recordingRejected };
    if (first) return { state: first.state, text: `Recording. ${sentence(first.text)}` };
    return { state: fifth?.state ?? "unknown", text: fifth?.text ?? checkCopy.checking };
  }
  if (fifth && (fifth.text === checkCopy.starting || fifth.text === checkCopy.saving)) return { state: "neutral", text: fifth.text };
  if (first && (first.id === "stream" || first.id === "port")) return { state: first.state, text: firstSentence(first.text) };
  const packets = find("packets");
  return { state: "neutral", text: packets ? `${checkCopy.ready}. ${sentence(packets.text)}` : checkCopy.ready };
}

export function captureLoss(snapshot: RecorderSnapshot): { dropped: number } | undefined {
  const source = snapshot.status?.recording ? snapshot.status : snapshot.lastCapture;
  const dropped = source?.engine === "native" ? source.counters?.dropped : undefined;
  return finite(dropped) && dropped > 0 ? { dropped } : undefined;
}

export function captureLossText(loss: { dropped: number }): string {
  return `Capture loss: the native queue dropped ${formatCount(loss.dropped)} packets before writing.`;
}

export function lastRecordingText(snapshot: RecorderSnapshot): string | undefined {
  const capture = snapshot.lastCapture;
  if (!capture) return undefined;
  const counters = capture.engine === "native" ? capture.counters ?? undefined : undefined;
  const counted = (value: number | undefined, label: string) => finite(value) ? `${formatCount(value)} ${label}` : undefined;
  const parts = [
    counted(counters?.received, "packets received"),
    `${countWithNoun(capture.sampleCount, "row")} decoded`,
    counted(counters?.rejected, "rejected"),
    counted(counters?.dropped, "dropped"),
  ].filter((part): part is string => part !== undefined);
  return `Last recording: ${parts.join(", ")}`;
}

export function receiverNowText(snapshot: RecorderSnapshot, simulator: Simulator, now: number): string | undefined {
  const status = snapshot.status;
  const packets = status?.receivers?.[simulator]?.packets;
  if (!snapshot.reachable || !status || status.recording || !finite(packets)) return undefined;
  const traffic = snapshot.packetsBySimulator[simulator];
  const at = traffic?.key === packetTrafficKey(status, simulator) ? traffic.changedAt : undefined;
  const last = at === undefined ? "" : `, last ${formatAge(now - at)} ago`;
  return `Receiver now: ${formatCount(packets)} ${packets === 1 ? "packet" : "packets"} counted outside native capture${last}`;
}
