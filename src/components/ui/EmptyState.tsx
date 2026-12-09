import React, { ReactNode } from "react";
import { StatusGlyph } from "./StatusBadge";
import { cx } from "./helpers";
import styles from "./EmptyState.module.scss";

export type EmptyStateStatus = "empty" | "loading" | "unavailable" | "error";

export interface EmptyStateProps {
  title: ReactNode;
  status?: EmptyStateStatus;
  headingLevel?: 2 | 3;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, status = "empty", headingLevel = 2, children, action, className }: EmptyStateProps) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return <div className={cx(styles.empty, className)} data-status={status} role={status === "loading" ? "status" : undefined}>
    <Heading className={styles.title}>
      {status === "error" && <StatusGlyph tone="failed" />}
      {status === "unavailable" && <StatusGlyph tone="neutral" />}
      <span>{title}</span>
    </Heading>
    {children !== undefined && <div className={styles.body}>{children}</div>}
    {status === "loading" && <div className={styles.lines} aria-hidden="true"><span /><span /><span /></div>}
    {action && <div className={styles.action}>{action}</div>}
  </div>;
}
