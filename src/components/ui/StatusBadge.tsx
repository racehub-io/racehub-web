import React, { ReactNode } from "react";
import { StatusTone, cx } from "./helpers";
import styles from "./StatusBadge.module.scss";

export interface StatusGlyphProps {
  tone: StatusTone;
  className?: string;
}

function glyphShape(tone: StatusTone) {
  switch (tone) {
    case "proven": return <path d="M3 8.5l3.2 3.2L13 4.8" />;
    case "not-checked": return <path d="M3 8h10" />;
    case "unknown": return <>
      <path d="M5.8 5.9a2.3 2.3 0 1 1 3.4 2c-.8.5-1.2 1-1.2 1.8v.4" />
      <circle className={styles.solid} cx="8" cy="12.6" r="1.1" />
    </>;
    case "neutral": return <circle cx="8" cy="8" r="5" />;
    case "warn": return <path d="M8 2.6l5.8 10.4H2.2z" />;
    case "failed": return <path d="M4 4l8 8M12 4l-8 8" />;
    case "recording": return <circle className={styles.solid} cx="8" cy="8" r="5" />;
    case "saving": return <>
      <circle cx="8" cy="8" r="5" />
      <path className={styles.solid} d="M8 3a5 5 0 0 1 0 10z" />
    </>;
  }
}

export function StatusGlyph({ tone, className }: StatusGlyphProps) {
  return <svg className={cx(styles.glyph, className)} data-tone={tone} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    {glyphShape(tone)}
  </svg>;
}

export interface StatusBadgeProps {
  tone: StatusTone;
  children: ReactNode;
  className?: string;
}

export function StatusBadge({ tone, children, className }: StatusBadgeProps) {
  return <span className={cx(styles.badge, className)} data-tone={tone}>
    <StatusGlyph tone={tone} />
    <span className={styles.word}>{children}</span>
  </span>;
}
