import { useCallback, useRef } from "react";
import type { Lap } from "../types";
import { chipFocusTarget, lapListCopy } from "./lapList";

function chipRemoveButton(list: HTMLElement, lapId: string): HTMLElement | null {
  return list.querySelector<HTMLElement>(`[data-lap-chip="${CSS.escape(lapId)}"] button[aria-label^="${lapListCopy.remove("")}"]`);
}

export function useChipFocus(laps: readonly Lap[], onRemove: (lap: Lap) => void, fallback: () => HTMLElement | null) {
  const listRef = useRef<HTMLUListElement>(null);
  const remove = useCallback((lap: Lap) => {
    const list = listRef.current;
    const target = chipFocusTarget(laps.map(item => item.lapId), lap.lapId);
    onRemove(lap);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const element = (list && target && list.isConnected ? chipRemoveButton(list, target) : null) ?? fallback();
      if (element && document.activeElement !== element) element.focus();
    }));
  }, [laps, onRemove, fallback]);
  return { listRef, remove };
}
