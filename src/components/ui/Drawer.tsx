import React, { ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";
import { Button } from "./Button";
import { uiCopy } from "./copy";
import { cx } from "./helpers";
import { useModalLayer } from "./useModalLayer";
import styles from "./Drawer.module.scss";

export interface DrawerProps {
  open: boolean;
  onClose(): void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  side?: "right" | "left";
  modal?: boolean;
  initialFocus?: RefObject<HTMLElement | null>;
  closeLabel?: string;
  className?: string;
}

export function Drawer({ open, onClose, title, children, footer, side = "right", modal = true, initialFocus,
  closeLabel = uiCopy.close, className }: DrawerProps) {
  const { dialogRef, titleId } = useModalLayer({ open, modal, onClose, initialFocus });
  if (!open) return null;
  return createPortal(<div className={styles.root} data-modal={modal}>
    {modal && <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />}
    <div ref={dialogRef} role="dialog" aria-modal={modal || undefined} aria-labelledby={titleId} tabIndex={-1}
      className={cx(styles.drawer, className)} data-side={side} data-modal={modal}>
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>{title}</h2>
        <Button variant="quiet" onClick={onClose} aria-label={closeLabel} title={closeLabel} className={styles.close}>
          <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </Button>
      </div>
      <div className={styles.body}>{children}</div>
      {footer && <div className={styles.footer}>{footer}</div>}
    </div>
  </div>, document.body);
}
