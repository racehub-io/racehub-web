import { RefObject, useCallback, useEffect, useRef, useState } from "react";
import { announce } from "../app/announce";
import { useNow } from "../app/useNow";
import { getRecorderSnapshot } from "./recorderStore";
import { captureResultText, stopConfirmText, stripContent } from "./recorderSummary";
import type { StripContent } from "./recorderSummary";
import { useRecorderActions, useRecorderSummary } from "./useRecorder";

export interface RecorderStripState {
  content: StripContent | undefined;
  confirmOpen: boolean;
  confirmText: string;
  busy: boolean;
  error?: string;
  stopButtonRef: RefObject<HTMLButtonElement>;
  openConfirm(): void;
  cancelConfirm(): void;
  confirmStop(): void;
  retry(): void;
  rootRef(node: HTMLElement | null): void;
}

function fallbackFocusTarget(): HTMLElement | null {
  return document.querySelector<HTMLElement>("h1[data-route-heading]") ?? document.querySelector<HTMLElement>("main");
}

function useReachabilityAnnouncements(unreachable: boolean, reachable: boolean): void {
  const previous = useRef(unreachable);
  useEffect(() => {
    if (unreachable && !previous.current) announce("Recorder not reachable");
    if (!unreachable && previous.current && reachable) announce("Recorder reachable again");
    previous.current = unreachable;
  }, [unreachable, reachable]);
}

function useFocusRescue(): (node: HTMLElement | null) => void {
  const current = useRef<HTMLElement | null>(null);
  return useCallback((node: HTMLElement | null) => {
    const previous = current.current;
    current.current = node;
    if (node || !previous?.contains(document.activeElement)) return;
    requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      fallbackFocusTarget()?.focus();
    });
  }, []);
}

export function useRecorderStrip(): RecorderStripState {
  const summary = useRecorderSummary();
  const now = useNow();
  const actions = useRecorderActions();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string>();
  const stopButtonRef = useRef<HTMLButtonElement>(null);
  const rootRef = useFocusRescue();
  const content = stripContent(summary, now);
  const recordingShown = content?.kind === "recording";
  useReachabilityAnnouncements(summary.unreachableWhileRecording, summary.reachable);
  useEffect(() => {
    if (!recordingShown) { setConfirmOpen(false); setError(undefined); }
  }, [recordingShown]);
  const openConfirm = useCallback(() => { setError(undefined); setConfirmOpen(true); }, []);
  const cancelConfirm = useCallback(() => { setError(undefined); setConfirmOpen(false); }, []);
  const confirmStop = useCallback(() => {
    void actions.stop().then(() => {
      const after = getRecorderSnapshot();
      if (after.localError) {
        setError(after.localError);
        announce(`Error: ${after.localError}`);
        return;
      }
      if (after.result) announce(captureResultText(after.result));
      setConfirmOpen(false);
    });
  }, [actions]);
  return {
    content, confirmOpen, confirmText: stopConfirmText(summary.name), busy: summary.pending === "stop", error,
    stopButtonRef, openConfirm, cancelConfirm, confirmStop, retry: actions.retry, rootRef,
  };
}
