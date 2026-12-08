import { RefObject, useLayoutEffect } from "react";

export type StickyRole = "shell" | "view";

const entries = new Map<HTMLElement, StickyRole>();
let observer: ResizeObserver | undefined;

function measure() {
  let shell = 0;
  let view = 0;
  entries.forEach((role, element) => {
    const height = element.getBoundingClientRect().height;
    if (role === "shell") shell += height;
    else view += height;
  });
  const root = document.documentElement.style;
  root.setProperty("--rh-shell-offset", `${Math.ceil(shell)}px`);
  root.setProperty("--rh-sticky-offset", `${Math.ceil(shell + view)}px`);
}

function register(element: HTMLElement, role: StickyRole): () => void {
  entries.set(element, role);
  observer ??= new ResizeObserver(measure);
  observer.observe(element);
  measure();
  return () => {
    entries.delete(element);
    observer?.unobserve(element);
    measure();
  };
}

export function useStickyStack(ref: RefObject<HTMLElement | null>, role: StickyRole = "view", active = true): void {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!active || !element) return undefined;
    return register(element, role);
  }, [ref, role, active]);
}
