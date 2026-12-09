import { useEffect, useRef, useState } from "react";
import { missingLaps, parquetReadCopy, rowsForSelection, selectionKey } from "../analysis/parquetRead";
import { useStore } from "../modules/context";
import type { TelemetryRow } from "./data";
import type { ParquetRecording } from "./parquet";
import { readParquetLaps } from "./parquetClient";

interface LoadedRows { id: string; lapIds: ReadonlySet<string>; rows: TelemetryRow[] }

export function useParquetSelection(recording: ParquetRecording | undefined, onLoadRows: (rows: TelemetryRow[]) => void) {
  const { store } = useStore();
  const selected = selectionKey(Object.keys(store.selectedLaps));
  const sessionId = store.selectedSession?.uniqueSessionId;
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const loaded = useRef<LoadedRows>();
  useEffect(() => {
    if (!recording || recording.index.id !== sessionId) return;
    const id = recording.index.id;
    const lapIds = selected ? selected.split("\n") : [];
    const cache: LoadedRows = loaded.current?.id === id ? loaded.current : { id, lapIds: new Set<string>(), rows: [] };
    const show = (next: LoadedRows) => {
      loaded.current = next;
      const rows = rowsForSelection(next.rows, lapIds);
      onLoadRows(rows);
      setProgress(lapIds.length ? parquetReadCopy.loaded(rows.length) : parquetReadCopy.selectLap);
    };
    setError("");
    const missing = missingLaps(cache.lapIds, lapIds);
    if (!missing.length) { show(cache); return; }
    const controller = new AbortController();
    setProgress(parquetReadCopy.loading);
    readParquetLaps(recording, missing, { signal: controller.signal, onProgress: setProgress })
      .then(rows => {
        if (!controller.signal.aborted) show({ id, lapIds: new Set([...cache.lapIds, ...missing]), rows: [...cache.rows, ...rows] });
      })
      .catch(failure => {
        if (controller.signal.aborted) return;
        loaded.current = undefined;
        onLoadRows([]);
        setError(failure instanceof Error ? failure.message : parquetReadCopy.failed);
        setProgress("");
      });
    return () => controller.abort();
  }, [recording, sessionId, selected, onLoadRows]);
  return { progress: recording?.index.id === sessionId ? progress : "", error: recording?.index.id === sessionId ? error : "" };
}
