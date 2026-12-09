import React from "react";
import { StatusGlyph, VisuallyHidden } from "../../ui";
import { cx } from "../../ui/helpers";
import { labelledSpoken, valueWithUnit } from "./monitorView";
import type { ValueView } from "./monitorView";
import styles from "./ValueCell.module.scss";

export type ValueCellVariant = "table" | "card" | "focused";

export interface ValueCellProps {
  view: ValueView;
  variant: ValueCellVariant;
  className?: string;
}

function shownText(view: ValueView, variant: ValueCellVariant): string {
  if (variant === "card") return view.cardText;
  if (variant === "focused") return valueWithUnit(view);
  return view.text;
}

export function ValueCell({ view, variant, className }: ValueCellProps) {
  const marked = variant !== "focused" && view.state === "retained";
  const note = variant === "focused" ? view.note : undefined;
  return <span className={cx(styles.value, className)} data-state={view.state} data-variant={variant}>
    <span className={styles.text} aria-hidden="true">{shownText(view, variant)}</span>
    {marked && <StatusGlyph tone="warn" className={styles.glyph} />}
    {note && <span className={styles.note} aria-hidden="true">{note}</span>}
    <VisuallyHidden>{labelledSpoken(view)}</VisuallyHidden>
  </span>;
}
