import type { MonitorState, Traffic } from "../components/Canvas/Recorder/monitor";

export type Simulator = "f1" | "iracing" | "rfactor2";

export interface ReceiverStatus { listening?: boolean; packets?: number; rejected?: number; lastPacketAt?: string | null; playerAvailable?: boolean }

export interface RecorderLimits { maxRows: number; maxBytes: number; minSampleHz: number; maxSampleHz: number; defaultSampleHz: number; defaultScope: "player" | "all" }

export interface RecorderStatus {
  recording: boolean; recordingId?: string | null; simulator: Simulator | null; name: string | null;
  scope: "player" | "all" | null; sampleHz: number | null; sampleCount: number;
  engine?: "native" | "javascript" | null; nativeAvailable?: boolean; captureRate?: "source" | "sampled";
  counters?: { received?: number; rejected?: number; dropped?: number; rows?: number; previewDropped?: number } | null;
  lastPacketAt?: string | null; lastSampleAt: string | null; error: string | null;
  ports: { f1: number; iracing: number; rfactor2: number };
  receivers?: Partial<Record<Simulator, ReceiverStatus>>; limits?: RecorderLimits;
}

export interface StartConfig { simulator: Simulator; name?: string; scope: "player" | "all"; sampleHz?: number; engine: "native" | "javascript" }

export type CaptureResult =
  | { kind: "saved"; id: string; name: string; rows: number; engine: "native" | "javascript"; storage: "recorder-reference" | "browser-copy" }
  | { kind: "import-failed"; id: string; reason: string }
  | { kind: "no-rows"; engine: "native" | "javascript"; received?: number; rejected?: number }
  | { kind: "stopped-by-recorder"; error: string | null };

export interface ReceiverBaseline { recordingId: string | null; simulator: Simulator; packets?: number; rejected?: number }

export interface RecorderSnapshot {
  mode: "pages" | "local";
  reachable: boolean; httpStatus?: number;
  checkedAt?: number;
  streamOpen: boolean;
  status?: RecorderStatus; statusAt?: number;
  lastKnownRecording?: { name: string | null; at: number };
  packets?: Traffic; rows?: Traffic;
  packetsBySimulator: Partial<Record<Simulator, Traffic>>;
  receiverBaseline?: ReceiverBaseline;
  pending: "" | "start" | "stop";
  lastCapture?: RecorderStatus; result?: CaptureResult; localError?: string;
  monitor: MonitorState; previewRows: number; previewReady: boolean;
}

export interface RecorderSessionSummary { id: string; name: string; simulator: Simulator; createdAt: string; trackName: string; rowCount: number; storage?: "parquet" }
