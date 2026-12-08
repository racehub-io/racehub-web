import { FocusEvent, useCallback, useId, useLayoutEffect, useRef } from "react";
import { clampShift } from "./helpers";
import { useControllableState } from "./useControllableState";
import { useEscapeLayer } from "./useEscapeLayer";
import { useOutsideClick } from "./useOutsideClick";

export interface PopupOptions {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?(open: boolean): void;
}

export function usePopup({ open: openProp, defaultOpen = false, onOpenChange }: PopupOptions = {}) {
  const [open, setOpen] = useControllableState(openProp, defaultOpen, onOpenChange);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const triggerId = useId();
  const popupId = useId();
  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, [setOpen]);
  const toggle = useCallback(() => setOpen(!open), [open, setOpen]);
  useEscapeLayer(open, () => close(true));
  useOutsideClick([rootRef], open, () => close(false));
  useLayoutEffect(() => {
    const popup = popupRef.current;
    if (!open || !popup) return;
    const rect = popup.getBoundingClientRect();
    const margin = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--rh-gutter")) || 0;
    const shift = clampShift(rect.left, rect.right, document.documentElement.clientWidth, margin);
    if (shift) popup.style.translate = `${shift}px 0`;
  }, [open]);
  const onBlur = (event: FocusEvent<HTMLElement>) => {
    const next = event.relatedTarget;
    if (open && next instanceof Node && !rootRef.current?.contains(next)) close(false);
  };
  return { open, setOpen, close, toggle, rootRef, triggerRef, popupRef, triggerId, popupId, onBlur };
}
