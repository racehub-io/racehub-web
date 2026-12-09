import type { NativeParquetDescriptor, ParquetRecording, ParquetSource, ReadOptions } from "./parquet";
import type { Simulator, TelemetryRow } from "./data";
import type { ParquetTask } from "./parquet.worker";
import ParquetWorker from "./parquet.worker?worker&inline";
import { saveParquet } from "./library";

function runTask<T>(task: ParquetTask, options: ReadOptions): Promise<T> {
  return new Promise((resolve, reject) => {
    options.signal?.throwIfAborted();
    const worker = new ParquetWorker();
    const finish = () => { worker.terminate(); options.signal?.removeEventListener("abort", abort); };
    const abort = () => { finish(); reject(new DOMException("The Parquet operation was cancelled.", "AbortError")); };
    options.signal?.addEventListener("abort", abort, { once: true });
    worker.onerror = () => { finish(); reject(new Error("The Parquet worker failed. The source file is unchanged.")); };
    worker.onmessage = (event: MessageEvent<{ progress?: string; result?: T; error?: string }>) => {
      if (event.data.progress) options.onProgress?.(event.data.progress);
      else if (event.data.error) { finish(); reject(new Error(event.data.error)); }
      else if (event.data.result !== undefined) { finish(); resolve(event.data.result); }
    };
    worker.postMessage(task);
  });
}

export function readParquetParts(sources: ParquetSource[], simulator?: Simulator, options: ReadOptions = {}) {
  return runTask<ParquetRecording>({ kind: "index", sources, simulator }, options);
}

export function setParquetCopyId(recording: ParquetRecording, id: string): void {
  const { index } = recording, prefix = `${encodeURIComponent(index.id)}:`;
  const copyLapId = (lapId: string) => `${encodeURIComponent(id)}:${lapId.slice(prefix.length)}`;
  recording.fileSessionId ??= index.id;
  index.id = id;
  for (const participant of index.participants) Object.assign(participant, { uniqueSessionId: id, lapIds: participant.lapIds.map(copyLapId) });
  for (const lap of index.laps) Object.assign(lap, { lapId: copyLapId(lap.lapId), sessionId: id, uniqueSessionId: id });
}

export async function importNativeParquet(descriptor: NativeParquetDescriptor, options: ReadOptions = {}) {
  const recording = await runTask<ParquetRecording>({ kind: "index", sources: descriptor.parts, metadata: descriptor }, options);
  options.signal?.throwIfAborted();
  await saveParquet(recording);
  return recording;
}

export function readParquetLaps(recording: ParquetRecording, lapIds: string[], options: ReadOptions = {}) {
  return runTask<TelemetryRow[]>({ kind: "load", recording, lapIds }, options);
}
