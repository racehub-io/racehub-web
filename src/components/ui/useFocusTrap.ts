import { RefObject, useEffect } from "react";
import { focusableWithin } from "./helpers";

export interface FocusTrapOptions {
  modal: boolean;
  initialFocus?: RefObject<HTMLElement | null>;
}

function inertOutside(container: HTMLElement): () => void {
  const changed = Array.from(document.body.children).filter(element =>
    !element.contains(container) && !element.hasAttribute("inert") && !element.hasAttribute("aria-live") && !(element instanceof HTMLScriptElement));
  changed.forEach(element => element.setAttribute("inert", ""));
  const overflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  return () => {
    changed.forEach(element => element.removeAttribute("inert"));
    document.body.style.overflow = overflow;
  };
}

function wrapTab(container: HTMLElement, event: KeyboardEvent) {
  if (event.key !== "Tab") return;
  const items = focusableWithin(container);
  if (!items.length) {
    event.preventDefault();
    container.focus();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === container)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

export function useFocusTrap(containerRef: RefObject<HTMLElement | null>, active: boolean, { modal, initialFocus }: FocusTrapOptions): void {
  useEffect(() => {
    const container = containerRef.current;
    if (!active || !container) return undefined;
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    const restoreOutside = modal ? inertOutside(container) : undefined;
    (initialFocus?.current ?? focusableWithin(container)[0] ?? container).focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (modal) wrapTab(container, event);
    };
    container.addEventListener("keydown", onKeyDown);
    return () => {
      container.removeEventListener("keydown", onKeyDown);
      restoreOutside?.();
      const current = document.activeElement;
      const focusLeft = !current || current === document.body || container.contains(current) || !container.isConnected;
      if (opener?.isConnected && focusLeft) opener.focus();
    };
  }, [active, modal, containerRef, initialFocus]);
}
