import React, { forwardRef } from "react";
import { Button, ButtonProps } from "./Button";
import { cx } from "./helpers";
import styles from "./ToggleButton.module.scss";

export interface ToggleButtonProps extends Omit<ButtonProps, "variant" | "busy" | "busyLabel" | "onClick" | "aria-pressed"> {
  pressed: boolean;
  onPressedChange(pressed: boolean): void;
}

export const ToggleButton = forwardRef<HTMLButtonElement, ToggleButtonProps>(function ToggleButton(
  { pressed, onPressedChange, className, children, ...rest }, ref) {
  return <Button ref={ref} {...rest} variant="secondary" aria-pressed={pressed}
    className={cx(styles.toggle, className)} onClick={() => onPressedChange(!pressed)}>
    <svg className={styles.mark} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <rect className={styles.box} x="1.5" y="1.5" width="13" height="13" rx="2" />
      {pressed && <path className={styles.check} d="M4.5 8.2l2.4 2.4 4.6-5" />}
    </svg>
    <span>{children}</span>
  </Button>;
});
