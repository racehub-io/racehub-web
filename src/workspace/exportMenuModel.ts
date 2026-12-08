import { exportCopy, exportOptions } from "../library/exportService.ts";
import type { ExportOption } from "../library/exportService";
import type { LibraryEntry } from "../library/libraryStore";
import type { TelemetrySession } from "../telemetry/data";
import { isUnsavedComparison, openEntryId, openSlotCopy } from "./openSlot.ts";
import type { OpenSlotState } from "./openSlot";

export interface ExportMenuInput {
  entryId: string;
  state: OpenSlotState;
  entries: readonly LibraryEntry[];
  status: "loading" | "ready" | "error";
  error?: string;
  selectedLapCount: number;
  pagesBuild: boolean;
}

export interface ExportMenuModel { options: ExportOption[]; note?: string; unavailable?: string; comparison?: TelemetrySession }
export type PopupSide = "start" | "end";

const readingLibrary = "Reading the library...";

const flags = { isLivePreview: false, isComparison: false } as const;

export function exportMenuModel(input: ExportMenuInput): ExportMenuModel {
  const open = input.state.status === "open" ? input.state.entry : undefined;
  if (isUnsavedComparison(open) && open.id === input.entryId) {
    return {
      options: exportOptions({ format: "json", storage: "browser-copy", selectedLapCount: 0, openInAnalyse: true,
        pagesBuild: input.pagesBuild, isLivePreview: false, isComparison: true }),
      comparison: open.local.document,
    };
  }
  const entry = input.entries.find(item => item.id === input.entryId);
  if (!entry && (open?.kind === "live-preview" || input.entryId.startsWith("live-"))) {
    return { options: exportOptions({ format: "json", storage: "browser-copy", selectedLapCount: 0, openInAnalyse: true,
      pagesBuild: input.pagesBuild, isLivePreview: true, isComparison: false }), note: exportCopy.livePreview };
  }
  if (!entry) {
    const unavailable = input.status === "loading" ? readingLibrary : input.status === "error" ? input.error ?? openSlotCopy.missing : openSlotCopy.missing;
    return { options: [], unavailable };
  }
  const openInAnalyse = open !== undefined && openEntryId(open) === entry.id;
  return {
    options: exportOptions({ format: entry.format, storage: entry.storage, partCount: entry.partCount, byteSize: entry.byteSize,
      selectedLapCount: openInAnalyse ? input.selectedLapCount : 0, openInAnalyse, pagesBuild: input.pagesBuild, ...flags }),
  };
}

export function popupSide(trigger: { left: number; right: number }, viewportWidth: number): PopupSide {
  return trigger.left + trigger.right <= viewportWidth ? "start" : "end";
}
