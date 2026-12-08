import { KeyboardEvent, useCallback, useRef, useState } from "react";
import { nextRovingIndex } from "./helpers";

export interface RovingIndex {
  focusIndex: number;
  setFocusIndex(index: number): void;
  focusItem(index: number): void;
  itemRef(index: number): (element: HTMLElement | null) => void;
  onKeyDown(event: KeyboardEvent<HTMLElement>): number | undefined;
}

export function useRovingIndex(count: number, initialIndex = 0): RovingIndex {
  const [focusIndex, setFocusIndex] = useState(initialIndex);
  const items = useRef<Array<HTMLElement | null>>([]);
  const focusItem = useCallback((index: number) => {
    setFocusIndex(index);
    items.current[index]?.focus();
  }, []);
  const itemRef = useCallback((index: number) => (element: HTMLElement | null) => {
    items.current[index] = element;
  }, []);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const next = nextRovingIndex(event.key, Math.min(focusIndex, count - 1), count);
    if (next === undefined) return undefined;
    event.preventDefault();
    focusItem(next);
    return next;
  };
  return { focusIndex: Math.min(focusIndex, Math.max(0, count - 1)), setFocusIndex, focusItem, itemRef, onKeyDown };
}
