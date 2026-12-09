import { useEffect } from "react";
import { useLatest } from "./useLatest";

interface Layer { close(): void }

const layers: Layer[] = [];

function onKeyDown(event: KeyboardEvent) {
  if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
  const top = layers[layers.length - 1];
  if (!top) return;
  event.preventDefault();
  event.stopPropagation();
  top.close();
}

export function hasEscapeLayer(): boolean {
  return layers.length > 0;
}

export function useEscapeLayer(active: boolean, onEscape: () => void): void {
  const handler = useLatest(onEscape);
  useEffect(() => {
    if (!active) return undefined;
    const layer: Layer = { close: () => handler.current() };
    layers.push(layer);
    if (layers.length === 1) document.addEventListener("keydown", onKeyDown);
    return () => {
      const index = layers.indexOf(layer);
      if (index >= 0) layers.splice(index, 1);
      if (!layers.length) document.removeEventListener("keydown", onKeyDown);
    };
  }, [active, handler]);
}
