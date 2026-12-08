import { useSyncExternalStore } from "react";
import type { HelpTopicId } from "./routes";

export interface HelpState { open: boolean; topic: HelpTopicId }

export const helpButtonId = "rh-help-button";

let state: HelpState = { open: false, topic: "get-started" };
let returnTarget: HTMLElement | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function focusedOutsideDialog(): HTMLElement | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || active === document.body) return null;
  return active.closest("[role=\"dialog\"]") ? null : active;
}

export function openHelp(topic?: HelpTopicId): void {
  const opener = focusedOutsideDialog();
  if (opener || !state.open) returnTarget = opener;
  state = { open: true, topic: topic ?? state.topic };
  emit();
}

export function closeHelp(): void {
  if (!state.open) return;
  const target = returnTarget;
  returnTarget = null;
  state = { ...state, open: false };
  emit();
  requestAnimationFrame(() => {
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const fallback = target?.isConnected ? target : document.getElementById(helpButtonId);
    fallback?.focus();
  });
}

function snapshot(): HelpState {
  return state;
}

export function useHelpState(): HelpState {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
