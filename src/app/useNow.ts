import { useCallback, useSyncExternalStore } from "react";

interface Ticker { now: number; listeners: Set<() => void>; timer?: ReturnType<typeof setInterval> }

const tickers = new Map<number, Ticker>();

function tickerFor(intervalMs: number): Ticker {
  let ticker = tickers.get(intervalMs);
  if (!ticker) {
    ticker = { now: Date.now(), listeners: new Set() };
    tickers.set(intervalMs, ticker);
  }
  return ticker;
}

function subscribeTicker(intervalMs: number, listener: () => void): () => void {
  const ticker = tickerFor(intervalMs);
  ticker.listeners.add(listener);
  if (!ticker.timer) {
    ticker.now = Date.now();
    ticker.timer = setInterval(() => {
      ticker.now = Date.now();
      ticker.listeners.forEach(notify => notify());
    }, intervalMs);
  }
  return () => {
    ticker.listeners.delete(listener);
    if (!ticker.listeners.size && ticker.timer) {
      clearInterval(ticker.timer);
      ticker.timer = undefined;
    }
  };
}

export function useNow(intervalMs = 1000): number {
  const interval = Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : 1000;
  const subscribe = useCallback((listener: () => void) => subscribeTicker(interval, listener), [interval]);
  const snapshot = useCallback(() => tickerFor(interval).now, [interval]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
