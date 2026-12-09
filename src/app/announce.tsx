import React, { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

interface Announcement { id: number; message: string; at: number }

export const repeatWindowMs = 2000;

let current: Announcement = { id: 0, message: "", at: Number.NEGATIVE_INFINITY };
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function snapshot(): Announcement {
  return current;
}

export function announce(message: string): void {
  const text = message.trim();
  const now = Date.now();
  if (!text || (text === current.message && now - current.at < repeatWindowMs)) return;
  current = { id: current.id + 1, message: text, at: now };
  listeners.forEach(listener => listener());
}

export function Announcer({ className }: { className?: string }) {
  const item = useSyncExternalStore(subscribe, snapshot, snapshot);
  return createPortal(<div className={className} aria-live="polite" aria-atomic="true">
    {item.message && <span key={item.id}>{item.message}</span>}
  </div>, document.body);
}
