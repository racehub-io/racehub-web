import React from "react";
import { Link } from "react-router-dom";
import { Button, InlineConfirm, StatusGlyph } from "../components/ui";
import { stripCopy } from "../recorder/recorderSummary";
import { useRecorderStrip } from "../recorder/useRecorderStrip";
import { routePath } from "./routes";
import styles from "./RecorderStrip.module.scss";

export function RecorderStrip() {
  const strip = useRecorderStrip();
  const { content } = strip;
  if (!content) return null;
  if (content.kind === "unreachable") {
    return <section ref={strip.rootRef} className={styles.strip} data-tone="warn" aria-label="Recorder status">
      <p className={styles.text} data-wrap>
        <StatusGlyph tone="warn" className={styles.glyph} />
        <span>{content.text}</span>
      </p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={strip.retry}>{stripCopy.retry}</Button>
      </div>
    </section>;
  }
  return <section ref={strip.rootRef} className={styles.strip} data-tone="rec" data-confirm={strip.confirmOpen || undefined}
    aria-label="Recording status">
    <p className={styles.text}>
      <StatusGlyph tone="recording" className={styles.glyph} />
      <span className={styles.lead}>{content.lead}</span>
      {content.game && <span className={styles.phoneHidden}> - {content.game}</span>}
      {content.engine && <span className={styles.desktopOnly}> - {content.engine}</span>}
      {content.rows && <span className={styles.phoneHidden}> - {content.rows}</span>}
      {content.lastRow && <span className={styles.desktopOnly}> - {content.lastRow}</span>}
    </p>
    {strip.confirmOpen
      ? <InlineConfirm className={styles.confirm} message={strip.confirmText} confirmLabel={stripCopy.confirmStop}
        busy={strip.busy} busyLabel={stripCopy.saving} error={strip.error} returnFocusRef={strip.stopButtonRef}
        onConfirm={strip.confirmStop} onCancel={strip.cancelConfirm} />
      : <div className={styles.actions}>
        <Link to={routePath({ name: "live" })} className={styles.link}>
          <span><span className={styles.phoneHidden}>Go to </span>Live</span>
        </Link>
        <Button ref={strip.stopButtonRef} variant="secondary" onClick={strip.openConfirm}>
          <span>Stop<span className={styles.phoneHidden}> and save...</span></span>
        </Button>
      </div>}
  </section>;
}
