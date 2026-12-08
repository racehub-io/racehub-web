import { useMemo, useSyncExternalStore } from "react";
import { useNow } from "../app/useNow";
import {
  addRecorderSession, getRecorderSnapshot, listRecorderSessions, retryRecorder, startRecorder, stopRecorder, subscribeRecorder,
} from "./recorderStore";
import { summarizeRecorder } from "./recorderSummary";
import type { RecorderSummary } from "./recorderSummary";
import type { RecorderSessionSummary, RecorderSnapshot, StartConfig } from "./types";

export type { RecorderSummary };

export function useRecorderSnapshot(): RecorderSnapshot {
  return useSyncExternalStore(subscribeRecorder, getRecorderSnapshot, getRecorderSnapshot);
}

export function useRecorderSummary(): RecorderSummary {
  const snapshot = useRecorderSnapshot();
  const now = useNow();
  return useMemo(() => summarizeRecorder(snapshot, now), [snapshot, now]);
}

export interface RecorderActions {
  start(config: StartConfig): Promise<void>; stop(): Promise<void>; retry(): void;
  addRecorderSession(id: string): Promise<void>;
  listRecorderSessions(): Promise<RecorderSessionSummary[]>;
}

const actions: RecorderActions = {
  start: startRecorder, stop: stopRecorder, retry: retryRecorder, addRecorderSession, listRecorderSessions,
};

export function useRecorderActions(): RecorderActions {
  return actions;
}
