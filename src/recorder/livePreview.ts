import { normalizeSession } from "../telemetry/data.ts";
import type { LocalSession, TelemetryRow } from "../telemetry/data";
import { hasDrivingData } from "../components/Canvas/Recorder/monitor.ts";
import type { RecorderStatus } from "./types";

function latestTrackName(rows: TelemetryRow[]): string {
  for (let index = rows.length - 1; index >= 0; index--) {
    const value = rows[index].track_name;
    if (typeof value === "string" && value) return value;
  }
  return "";
}

export function buildLivePreview(rows: TelemetryRow[], status: RecorderStatus, documentId: string, createdAt: string): LocalSession | undefined {
  if (!status.simulator || !hasDrivingData(rows)) return undefined;
  const sorted = [...rows].sort((a, b) => a.sessionTime - b.sessionTime);
  return normalizeSession({
    format: "racehub-telemetry", version: 1, id: documentId, simulator: status.simulator,
    name: `${status.name || "Recording"} (live preview)`, createdAt,
    trackName: latestTrackName(sorted), rows: sorted,
  });
}
