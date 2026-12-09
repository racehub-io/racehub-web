import { useCallback, useEffect, useState } from "react";
import { formatCount } from "../app/format";
import { useLibraryCatalogue } from "../library/useLibraryCatalogue";
import { previewRowLimit } from "../recorder/recorderStore";
import { useRecorderSnapshot } from "../recorder/useRecorder";
import { isUnsavedComparison } from "../workspace/openSlot";
import type { OpenSlotState } from "../workspace/openSlot";
import { useOpenSession } from "../workspace/useOpenSession";
import { analyseCopy, comparisonNames } from "./analyseModel";

export type BannerModel =
  | { kind: "none" }
  | { kind: "preview"; text: string; returnLabel?: string }
  | { kind: "preview-ended"; text: string; returnLabel?: string; savedId?: string }
  | { kind: "comparison"; text: string }
  | { kind: "held-comparison"; text: string };

export interface ComparisonSave {
  busy: boolean;
  error: string;
  run(): void;
}

export function useComparisonSave(say: (text: string) => void): ComparisonSave {
  const { saveComparison, state } = useOpenSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = state.status === "open" && isUnsavedComparison(state.entry) ? state.entry.name
    : state.status === "open" && isUnsavedComparison(state.returnTo) ? state.returnTo.name : "";
  const run = useCallback(() => {
    if (busy) return;
    setBusy(true);
    setError("");
    saveComparison().then(() => say(analyseCopy.saved(name)), (failure: unknown) =>
      setError(failure instanceof Error && failure.message ? failure.message : analyseCopy.saveComparison))
      .finally(() => setBusy(false));
  }, [busy, saveComparison, say, name]);
  return { busy, error, run };
}

function returnLabel(slot: OpenSlotState): string | undefined {
  if (slot.status !== "open" || !slot.returnTo || slot.returnTo.kind === "live-preview") return undefined;
  return analyseCopy.returnTo(slot.returnTo.name);
}

export function useAnalyseBanners(): { banner: BannerModel; keep(): void; openSaved(): void; returnToPrevious(): void } {
  const { state, openInAnalyse, returnToPrevious } = useOpenSession();
  const recorder = useRecorderSnapshot();
  const { entries } = useLibraryCatalogue();
  const [kept, setKept] = useState(false);
  const entry = state.status === "open" ? state.entry : undefined;
  const ended = entry?.kind === "live-preview" && entry.ended;
  useEffect(() => { if (!ended) setKept(false); }, [ended]);
  const rows = formatCount(previewRowLimit);
  const savedId = recorder.result?.kind === "saved" && entry?.kind === "live-preview" && entry.recordingId
    && recorder.lastCapture?.recordingId === entry.recordingId ? recorder.result.id : undefined;
  let banner: BannerModel = { kind: "none" };
  if (entry?.kind === "live-preview" && !entry.ended) {
    banner = { kind: "preview", text: analyseCopy.previewBanner(rows, recorder.status?.engine === "native"), returnLabel: returnLabel(state) };
  } else if (entry?.kind === "live-preview" && !kept) {
    banner = { kind: "preview-ended", text: analyseCopy.previewEnded(rows), returnLabel: returnLabel(state), ...(savedId ? { savedId } : {}) };
  } else if (isUnsavedComparison(entry)) {
    banner = { kind: "comparison", text: analyseCopy.comparisonBanner(comparisonNames(entry.sourceIds, entries) ?? [entry.name]) };
  } else if (state.status === "open" && isUnsavedComparison(state.returnTo)) {
    banner = { kind: "held-comparison", text: analyseCopy.heldComparison(state.returnTo.name) };
  }
  return {
    banner,
    keep: () => setKept(true),
    openSaved: () => { if (savedId) openInAnalyse(savedId); },
    returnToPrevious,
  };
}
