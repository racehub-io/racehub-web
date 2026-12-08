import { useCallback, useState } from "react";
import { useLatest } from "./useLatest";

export function useControllableState<T>(value: T | undefined, defaultValue: T, onChange?: (next: T) => void): [T, (next: T) => void] {
  const [own, setOwn] = useState(defaultValue);
  const controlled = value !== undefined;
  const change = useLatest(onChange);
  const set = useCallback((next: T) => {
    if (!controlled) setOwn(next);
    change.current?.(next);
  }, [controlled, change]);
  return [controlled ? value : own, set];
}
