import React, { ReactNode } from "react";
import { StatusGlyph } from "./StatusBadge";
import { uiCopy } from "./copy";
import { PanelStatus, cx, panelShowsContent } from "./helpers";
import styles from "./Panel.module.scss";

export interface PanelProps {
  title: ReactNode;
  headingLevel?: 2 | 3;
  headingId?: string;
  unit?: string;
  actions?: ReactNode;
  status?: PanelStatus;
  statusText?: string;
  message?: ReactNode;
  messageAction?: ReactNode;
  collapsed?: boolean;
  bodyId?: string;
  children?: ReactNode;
  className?: string;
}

export function Panel({ title, headingLevel = 2, headingId, unit, actions, status = "ready", statusText, message,
  messageAction, collapsed = false, bodyId, children, className }: PanelProps) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const busy = status === "loading" || status === "updating";
  const overlay = statusText ?? (status === "loading" ? uiCopy.reading : uiCopy.updating);
  return <div className={cx(styles.panel, className)} data-status={status} data-collapsed={collapsed || undefined}>
    <div className={styles.header}>
      <Heading id={headingId} className={styles.title}>
        {title}
        {unit && <span className={styles.unit}>{unit}</span>}
      </Heading>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
    <div id={bodyId} className={styles.body} hidden={collapsed} aria-busy={busy || undefined}>
      {!collapsed && (panelShowsContent(status) ? children : <div className={styles.message}>
        <p className={styles.messageText}>
          {status === "error" && <StatusGlyph tone="failed" />}
          <span>{message}</span>
        </p>
        {messageAction && <div className={styles.messageAction}>{messageAction}</div>}
      </div>)}
      {!collapsed && busy && <p className={styles.overlay}>{overlay}</p>}
    </div>
  </div>;
}
