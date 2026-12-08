import React, { ButtonHTMLAttributes, forwardRef, useId } from "react";
import { cx, guardClick, isInactive, joinIds } from "./helpers";
import { VisuallyHidden } from "./VisuallyHidden";
import styles from "./Button.module.scss";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "disabled"> {
  variant?: ButtonVariant;
  disabledReason?: string;
  hideDisabledReason?: boolean;
  busy?: boolean;
  busyLabel?: string;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", disabledReason, hideDisabledReason = false, busy = false, busyLabel, className, children, onClick, type = "button",
    ...rest }, ref) {
  const reasonId = useId();
  const inactive = isInactive({ busy, disabledReason, ariaDisabled: rest["aria-disabled"] });
  return <>
    <button ref={ref} type={type} {...rest}
      className={cx(styles.button, className)}
      data-variant={variant}
      data-busy={busy || undefined}
      aria-disabled={inactive || undefined}
      aria-busy={busy || undefined}
      aria-describedby={joinIds(rest["aria-describedby"], disabledReason && reasonId)}
      onClick={event => guardClick(event, inactive, onClick)}>
      {busyLabel === undefined ? children : <span className={styles.labels}>
        <span className={styles.label} data-shown={!busy}>{children}</span>
        <span className={styles.label} data-shown={busy}>{busyLabel}</span>
      </span>}
    </button>
    {disabledReason && (hideDisabledReason
      ? <VisuallyHidden id={reasonId}>{disabledReason}</VisuallyHidden>
      : <span id={reasonId} className={styles.reason}>{disabledReason}</span>)}
  </>;
});
