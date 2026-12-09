import React, { ReactNode, useId } from "react";
import { StatusGlyph } from "./StatusBadge";
import { cx, progressPercent } from "./helpers";
import styles from "./ProgressBar.module.scss";

export interface ProgressBarProps {
  label: ReactNode;
  value?: number;
  max?: number;
  error?: string;
  className?: string;
}

export function ProgressBar({ label, value, max = 1, error, className }: ProgressBarProps) {
  const labelId = useId();
  const errorId = useId();
  const percent = progressPercent(value, max);
  const determinate = percent !== undefined;
  return <div className={cx(styles.progress, className)} data-error={error ? "true" : undefined}>
    <div role="progressbar" aria-labelledby={labelId} aria-describedby={error ? errorId : undefined}
      aria-valuemin={determinate ? 0 : undefined} aria-valuemax={determinate ? 100 : undefined}
      aria-valuenow={determinate ? Math.round(percent) : undefined} className={styles.meter}>
      <span id={labelId} className={styles.label}>{label}</span>
      {determinate && <span className={styles.track} aria-hidden="true">
        <span className={styles.fill} style={{ width: `${percent}%` }} />
      </span>}
    </div>
    {error && <p id={errorId} className={styles.error}><StatusGlyph tone="failed" />{error}</p>}
  </div>;
}
