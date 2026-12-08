import { useSyncExternalStore } from "react";

export type ShortcutAction = "go-live" | "go-sessions" | "go-analyse" | "open-help" | "focus-search";

export const shortcutSettingKey = "racehub:shortcuts:v1";
export const sequenceTimeoutMs = 1500;

export interface ShortcutSequence { pending: boolean; at: number }

export const idleSequence: ShortcutSequence = { pending: false, at: 0 };

export interface ShortcutInput {
  key: string;
  now: number;
  enabled: boolean;
  textEntry: boolean;
  modifier: boolean;
  repeat?: boolean;
}

export interface ShortcutStep { sequence: ShortcutSequence; action?: ShortcutAction }

export interface FocusTarget { tagName?: string; type?: string; isContentEditable?: boolean; role?: string | null }

const goKeys: Readonly<Record<string, ShortcutAction>> = { l: "go-live", s: "go-sessions", a: "go-analyse" };
const modifierKeys = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "AltGraph", "Fn"]);
const nonTextInputs = new Set(["button", "checkbox", "radio", "range", "reset", "submit", "color", "file", "image"]);
const textRoles = new Set(["textbox", "searchbox", "combobox", "spinbutton"]);

export function isTextEntry(target: FocusTarget | null | undefined): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = (target.tagName ?? "").toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") return !nonTextInputs.has((target.type || "text").toLowerCase());
  return textRoles.has(target.role ?? "");
}

export function nextShortcut(sequence: ShortcutSequence, input: ShortcutInput): ShortcutStep {
  if (modifierKeys.has(input.key) || input.repeat) return { sequence };
  if (!input.enabled || input.textEntry || input.modifier) return { sequence: idleSequence };
  if (sequence.pending && input.now - sequence.at <= sequenceTimeoutMs && goKeys[input.key]) {
    return { sequence: idleSequence, action: goKeys[input.key] };
  }
  if (input.key === "g") return { sequence: { pending: true, at: input.now } };
  if (input.key === "?") return { sequence: idleSequence, action: "open-help" };
  if (input.key === "/") return { sequence: idleSequence, action: "focus-search" };
  return { sequence: idleSequence };
}

let memory: boolean | undefined;
const listeners = new Set<() => void>();

export function readShortcutSetting(): boolean {
  try {
    const stored = globalThis.localStorage?.getItem(shortcutSettingKey);
    if (stored === "off") return false;
    if (stored === "on") return true;
  } catch {
    return memory ?? true;
  }
  return memory ?? true;
}

function persistShortcutSetting(on: boolean): boolean {
  try {
    globalThis.localStorage?.setItem(shortcutSettingKey, on ? "on" : "off");
    return true;
  } catch {
    return false;
  }
}

export function writeShortcutSetting(on: boolean): void {
  memory = on;
  persistShortcutSetting(on);
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function shortcutSetting(): boolean {
  if (memory === undefined) memory = readShortcutSetting();
  return memory;
}

export function useShortcutSetting(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, shortcutSetting, shortcutSetting);
  return [on, writeShortcutSetting];
}
