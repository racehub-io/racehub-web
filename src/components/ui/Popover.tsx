import React, { ReactNode, useEffect } from "react";
import { Button, ButtonVariant } from "./Button";
import { cx, focusableWithin, triggerReason } from "./helpers";
import { usePopup } from "./usePopup";
import styles from "./Popover.module.scss";

export interface PopoverProps {
  label: ReactNode;
  title: string;
  children: ReactNode | ((close: () => void) => ReactNode);
  open?: boolean;
  onOpenChange?(open: boolean): void;
  triggerVariant?: ButtonVariant;
  triggerLabel?: string;
  triggerDisabledReason?: string;
  triggerDescribedBy?: string;
  align?: "start" | "end";
  className?: string;
  panelClassName?: string;
}

function usePopover(open: boolean | undefined, onOpenChange: ((open: boolean) => void) | undefined) {
  const popup = usePopup({ open, onOpenChange });
  const panelRef = popup.popupRef;
  useEffect(() => {
    const panel = panelRef.current;
    if (popup.open && panel) (focusableWithin(panel)[0] ?? panel).focus();
  }, [popup.open, panelRef]);
  return { popup, panelRef, closeAndReturn: () => popup.close(true) };
}

export function Popover({ label, title, children, open, onOpenChange, triggerVariant = "secondary", triggerLabel,
  triggerDisabledReason, triggerDescribedBy, align = "start", className, panelClassName }: PopoverProps) {
  const { popup, panelRef, closeAndReturn } = usePopover(open, onOpenChange);
  return <div ref={popup.rootRef} className={cx(styles.popover, className)} onBlur={popup.onBlur}>
    <Button ref={popup.triggerRef} id={popup.triggerId} variant={triggerVariant} aria-label={triggerLabel}
      aria-haspopup="dialog" aria-expanded={popup.open} aria-controls={popup.open ? popup.popupId : undefined}
      {...triggerReason(triggerDisabledReason, triggerDescribedBy)} onClick={popup.toggle}>
      {label}
    </Button>
    {popup.open && <div ref={panelRef} id={popup.popupId} role="dialog" aria-label={title} tabIndex={-1}
      className={cx(styles.panel, panelClassName)} data-align={align}>
      {typeof children === "function" ? children(closeAndReturn) : children}
    </div>}
  </div>;
}
