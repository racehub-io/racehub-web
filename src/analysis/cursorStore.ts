import { useSyncExternalStore } from "react";

export type CursorSource = "pointer" | "keyboard" | "clear";

export interface CursorSnapshot {
  x: number | undefined;
  source: CursorSource;
  sequence: number;
}

export interface FrameScheduler {
  request(callback: () => void): number;
  cancel(handle: number): void;
}

export interface CursorStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): CursorSnapshot;
  point(x: number | undefined): void;
  step(x: number): void;
  clear(): void;
}

export const cursorSmallStep = 0.01;
export const cursorLargeStep = 0.1;

const initial: CursorSnapshot = { x: undefined, source: "clear", sequence: 0 };

function browserFrames(): FrameScheduler {
  if (typeof globalThis.requestAnimationFrame === "function") {
    return { request: callback => globalThis.requestAnimationFrame(callback), cancel: handle => globalThis.cancelAnimationFrame(handle) };
  }
  return { request: callback => Number(setTimeout(callback, 16)), cancel: handle => clearTimeout(handle) };
}

export function createCursorStore(scheduler?: FrameScheduler): CursorStore {
  let snapshot = initial;
  let pending: { x: number | undefined } | undefined;
  let frame: number | undefined;
  let frames = scheduler;
  const listeners = new Set<() => void>();
  const schedule = () => (frames ??= browserFrames());

  const commit = (x: number | undefined, source: CursorSource) => {
    const value = typeof x === "number" && Number.isFinite(x) ? x : undefined;
    const nextSource: CursorSource = value === undefined ? "clear" : source;
    if (value === snapshot.x && nextSource === snapshot.source) return;
    snapshot = { x: value, source: nextSource, sequence: snapshot.sequence + 1 };
    listeners.forEach(listener => listener());
  };
  const cancelPending = () => {
    if (frame !== undefined) schedule().cancel(frame);
    frame = undefined;
    pending = undefined;
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    point(x) {
      pending = { x };
      if (frame !== undefined) return;
      frame = schedule().request(() => {
        const next = pending;
        frame = undefined;
        pending = undefined;
        if (next) commit(next.x, "pointer");
      });
    },
    step(x) {
      cancelPending();
      commit(x, "keyboard");
    },
    clear() {
      cancelPending();
      commit(undefined, "clear");
    },
  };
}

export const analysisCursor = createCursorStore();

export function useCursor(store: CursorStore = analysisCursor): CursorSnapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

export function useCursorX(store: CursorStore = analysisCursor): number | undefined {
  return useSyncExternalStore(store.subscribe, () => store.getSnapshot().x, () => store.getSnapshot().x);
}

export function cursorKeyStep(key: string, shiftKey: boolean, current: number | undefined, range: readonly [number, number]): number | undefined {
  const [low, high] = range;
  if (!Number.isFinite(low) || !Number.isFinite(high) || high < low) return undefined;
  const width = high - low;
  const start = typeof current === "number" && Number.isFinite(current) ? current : low;
  const clamp = (value: number) => Math.min(high, Math.max(low, value));
  switch (key) {
    case "ArrowLeft": return clamp(start - width * (shiftKey ? cursorLargeStep : cursorSmallStep));
    case "ArrowRight": return clamp(start + width * (shiftKey ? cursorLargeStep : cursorSmallStep));
    case "PageDown": return clamp(start - width * cursorLargeStep);
    case "PageUp": return clamp(start + width * cursorLargeStep);
    case "Home": return low;
    case "End": return high;
    default: return undefined;
  }
}
