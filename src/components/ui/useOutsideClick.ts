import { RefObject, useEffect } from "react";
import { useLatest } from "./useLatest";

export function useOutsideClick(refs: ReadonlyArray<RefObject<HTMLElement | null>>, active: boolean, onOutside: () => void): void {
  const handler = useLatest(onOutside);
  const targets = useLatest(refs);
  useEffect(() => {
    if (!active) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (targets.current.some(ref => ref.current?.contains(target))) return;
      handler.current();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [active, handler, targets]);
}
