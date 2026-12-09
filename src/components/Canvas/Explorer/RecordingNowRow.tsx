import React from "react";
import { Link } from "react-router-dom";
import { StatusGlyph } from "../../ui";
import { useRecordingNow } from "./useSessionsView";
import styles from "./SessionList.module.scss";

export function RecordingNowRow() {
  const now = useRecordingNow();
  if (!now) return null;
  return <div className={styles.recordingNow}>
    <p className={styles.recordingText}><StatusGlyph tone="recording" className={styles.recGlyph} /> {now.text}</p>
    <Link className={styles.linkButton} to={now.livePath}>{now.actionLabel}</Link>
  </div>;
}
