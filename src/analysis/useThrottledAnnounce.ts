import { useCallback, useEffect, useRef } from "react";
import { announce } from "../app/announce";

export const announceIntervalMs = 500;

export function useThrottledAnnounce(intervalMs = announceIntervalMs): (message: string) => void {
  const last = useRef(0);
  const pending = useRef<string>();
  const timer = useRef<number>();
  useEffect(() => () => { if (timer.current !== undefined) window.clearTimeout(timer.current); }, []);
  return useCallback((message: string) => {
    const now = Date.now();
    const wait = last.current + intervalMs - now;
    if (wait <= 0 && timer.current === undefined) {
      last.current = now;
      announce(message);
      return;
    }
    pending.current = message;
    if (timer.current !== undefined) return;
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      last.current = Date.now();
      if (pending.current) announce(pending.current);
      pending.current = undefined;
    }, Math.max(0, wait));
  }, [intervalMs]);
}
