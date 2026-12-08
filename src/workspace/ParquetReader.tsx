import { useEffect } from "react";
import type { TelemetryRow } from "../telemetry/data";
import type { ParquetRecording } from "../telemetry/parquet";
import { useParquetSelection } from "../telemetry/useParquetSelection";

export interface ParquetReaderProps {
  recording: ParquetRecording;
  onLoadRows(rows: TelemetryRow[]): void;
  onStatus(status: { progress: string; error: string }): void;
}

export function ParquetReader({ recording, onLoadRows, onStatus }: ParquetReaderProps): null {
  const { progress, error } = useParquetSelection(recording, onLoadRows);
  useEffect(() => { onStatus({ progress, error }); }, [progress, error, onStatus]);
  return null;
}
