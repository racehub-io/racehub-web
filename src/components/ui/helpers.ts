import type { MouseEvent } from "react";

export type StatusTone = "proven" | "not-checked" | "unknown" | "neutral" | "warn" | "failed" | "recording" | "saving";

export type CheckStepState = "ok" | "neutral" | "warn" | "fail" | "rec" | "not-checked" | "unknown";

export type NoticeTone = "info" | "ok" | "warn" | "error" | "rec" | "progress";

export type PanelStatus = "ready" | "loading" | "updating" | "empty" | "unavailable" | "error";

type Booleanish = boolean | "true" | "false";

const checkTones: Record<CheckStepState, StatusTone> = {
  "ok": "proven",
  "neutral": "neutral",
  "warn": "warn",
  "fail": "failed",
  "rec": "recording",
  "not-checked": "not-checked",
  "unknown": "unknown",
};

const noticeTones: Record<NoticeTone, StatusTone | undefined> = {
  "info": undefined,
  "ok": "proven",
  "warn": "warn",
  "error": "failed",
  "rec": "recording",
  "progress": "saving",
};

export function toneForCheck(state: CheckStepState): StatusTone {
  return checkTones[state];
}

export function toneForNotice(tone: NoticeTone): StatusTone | undefined {
  return noticeTones[tone];
}

export function panelShowsContent(status: PanelStatus): boolean {
  return status === "ready" || status === "loading" || status === "updating";
}

export function joinIds(...ids: Array<string | false | null | undefined>): string | undefined {
  const value = ids.filter((id): id is string => Boolean(id)).join(" ");
  return value || undefined;
}

export function clampShift(left: number, right: number, viewportWidth: number, margin: number): number {
  if (right - left > viewportWidth - 2 * margin || left < margin) return margin - left;
  return right > viewportWidth - margin ? viewportWidth - margin - right : 0;
}

export function cx(...names: Array<string | false | null | undefined>): string {
  return names.filter((name): name is string => Boolean(name)).join(" ");
}

export function isTrue(value: Booleanish | undefined): boolean {
  return value === true || value === "true";
}

export function isInactive({ busy, disabledReason, ariaDisabled }: { busy?: boolean; disabledReason?: string; ariaDisabled?: Booleanish }): boolean {
  return Boolean(busy || disabledReason) || isTrue(ariaDisabled);
}

export function triggerReason(disabledReason: string | undefined, describedBy: string | undefined):
  { disabledReason?: string; "aria-disabled"?: true; "aria-describedby"?: string } {
  if (describedBy === undefined) return { disabledReason };
  return disabledReason ? { "aria-disabled": true, "aria-describedby": describedBy } : { "aria-describedby": describedBy };
}

export function guardClick<T extends Element>(event: MouseEvent<T>, inactive: boolean, onClick?: (event: MouseEvent<T>) => void): void {
  if (inactive) {
    event.preventDefault();
    return;
  }
  onClick?.(event);
}

export function isPlainClick(event: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export function nextRovingIndex(key: string, index: number, count: number): number | undefined {
  if (count <= 0) return undefined;
  if (key === "ArrowDown" || key === "ArrowRight") return (index + 1) % count;
  if (key === "ArrowUp" || key === "ArrowLeft") return (index - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return undefined;
}

export function selectedLabel(options: ReadonlyArray<{ value: string; label: string }>, value: string): string {
  return options.find(option => option.value === value)?.label ?? value;
}

export function progressPercent(value: number | undefined, max: number | undefined): number | undefined {
  if (value === undefined || !Number.isFinite(value)) return undefined;
  const limit = max !== undefined && Number.isFinite(max) && max > 0 ? max : 1;
  return Math.min(100, Math.max(0, (value / limit) * 100));
}

const focusableSelector = [
  "a[href]", "area[href]", "button", "input:not([type=\"hidden\"])", "select", "textarea", "summary", "iframe",
  "[contenteditable=\"\"]", "[contenteditable=\"true\"]", "[tabindex]",
].join(",");

export function focusableWithin(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(focusableSelector)).filter(element =>
    !element.matches(":disabled") && element.tabIndex >= 0 && !element.closest("[hidden], [inert]")
    && element.getClientRects().length > 0);
}
