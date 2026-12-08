import React, { ReactNode, useId } from "react";
import { StatusGlyph } from "./StatusBadge";
import { VisuallyHidden } from "./VisuallyHidden";
import { uiCopy } from "./copy";
import { cx, guardClick, joinIds } from "./helpers";
import styles from "./Chip.module.scss";

type ChipRemove = { onRemove: () => void; removeLabel: string } | { onRemove?: undefined; removeLabel?: undefined };

export type ChipProps = ChipRemove & {
  children: ReactNode;
  swatch?: string;
  dash?: string;
  reference?: boolean;
  stale?: boolean;
  pressed?: boolean;
  onClick?: () => void;
  disabledReason?: string;
  className?: string;
};

export function Chip({ children, swatch, dash, reference = false, stale = false, pressed, onClick, disabledReason,
  onRemove, removeLabel, className }: ChipProps) {
  const reasonId = useId();
  const content = <>
    {swatch && <svg className={styles.swatch} viewBox="0 0 16 8" aria-hidden="true" focusable="false" data-series="">
      <line x1="1" y1="4" x2="15" y2="4" style={{ stroke: swatch }} strokeDasharray={dash || undefined} />
    </svg>}
    {stale && <StatusGlyph tone="warn" />}
    <span className={styles.label}>{children}</span>
    {reference && <span className={styles.ref}><span aria-hidden="true">{uiCopy.reference}</span><VisuallyHidden>{uiCopy.referenceName}</VisuallyHidden></span>}
  </>;
  return <span className={cx(styles.chip, className)} data-stale={stale || undefined} data-static={!onClick && !onRemove ? "" : undefined}>
    {onClick
      ? <button type="button" className={styles.main} aria-pressed={pressed}
        aria-disabled={disabledReason ? true : undefined} aria-describedby={joinIds(disabledReason && reasonId)}
        onClick={event => guardClick(event, Boolean(disabledReason), onClick)}>{content}</button>
      : <span className={styles.main}>{content}</span>}
    {onRemove && <button type="button" className={styles.remove} aria-label={removeLabel} title={removeLabel}
      onClick={onRemove}>
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" /></svg>
    </button>}
    {disabledReason && <span id={reasonId} className={styles.reason}>{disabledReason}</span>}
  </span>;
}
