import React, { ReactNode, RefObject, useId } from "react";
import { Button } from "./Button";
import { StatusGlyph } from "./StatusBadge";
import { uiCopy } from "./copy";
import { cx } from "./helpers";
import { useConfirmFocus } from "./useConfirmFocus";
import { useEscapeLayer } from "./useEscapeLayer";
import styles from "./InlineConfirm.module.scss";

export interface InlineConfirmProps {
  message: ReactNode;
  confirmLabel: string;
  onConfirm(): void;
  onCancel(): void;
  cancelLabel?: string;
  tone?: "primary" | "danger";
  busy?: boolean;
  busyLabel?: string;
  error?: string;
  returnFocusRef?: RefObject<HTMLElement | null>;
  className?: string;
}

export function InlineConfirm({ message, confirmLabel, onConfirm, onCancel, cancelLabel = uiCopy.cancel, tone = "primary",
  busy = false, busyLabel = uiCopy.working, error, returnFocusRef, className }: InlineConfirmProps) {
  const messageId = useId();
  const { cancelRef, returnFocus } = useConfirmFocus(returnFocusRef);
  const cancel = () => {
    if (busy) return;
    onCancel();
    returnFocus();
  };
  useEscapeLayer(true, cancel);
  return <div role="group" aria-labelledby={messageId} className={cx(styles.confirm, className)} data-tone={tone}>
    <p id={messageId} className={styles.message}>{message}</p>
    {error && <p className={styles.error}><StatusGlyph tone="failed" /><span><strong>{uiCopy.errorLead}</strong> {error}</span></p>}
    <div className={styles.actions}>
      <Button variant={tone} busy={busy} busyLabel={busyLabel} onClick={onConfirm}>{confirmLabel}</Button>
      <Button ref={cancelRef} variant="secondary" disabledReason={busy ? uiCopy.busyReason : undefined} onClick={cancel}>
        {cancelLabel}
      </Button>
    </div>
  </div>;
}
