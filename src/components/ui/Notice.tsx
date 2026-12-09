import React, { ReactNode } from "react";
import { StatusGlyph } from "./StatusBadge";
import { uiCopy } from "./copy";
import { NoticeTone, cx, toneForNotice } from "./helpers";
import styles from "./Notice.module.scss";

export interface NoticeProps {
  tone?: NoticeTone;
  title?: ReactNode;
  lead?: string;
  children?: ReactNode;
  actions?: ReactNode;
  live?: "alert" | "status";
  id?: string;
  className?: string;
}

export function Notice({ tone = "info", title, lead, children, actions, live, id, className }: NoticeProps) {
  const glyph = toneForNotice(tone);
  const leadWord = lead ?? (tone === "error" ? uiCopy.errorLead : undefined);
  const leadNode = leadWord && <strong className={styles.lead}>{leadWord} </strong>;
  return <div id={id} className={cx(styles.notice, className)} data-tone={tone} role={live}>
    {glyph && <StatusGlyph tone={glyph} className={styles.glyph} />}
    <div className={styles.body}>
      {title !== undefined && <p className={styles.title}>{leadNode}{title}</p>}
      {children !== undefined && <div className={styles.text}>{title === undefined && leadNode}{children}</div>}
    </div>
    {actions && <div className={styles.actions}>{actions}</div>}
  </div>;
}
