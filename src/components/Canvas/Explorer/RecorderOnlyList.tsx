import React, { useId } from "react";
import { Button, Notice, uiCopy } from "../../ui";
import { sessionsCopy } from "./sessionCopy";
import type { RecorderOnlyRow } from "./sessionCopy";
import type { RecorderOnlyView } from "./useSessionsView";
import styles from "./SessionList.module.scss";

function RecorderRow({ row, recorder }: { row: RecorderOnlyRow; recorder: RecorderOnlyView }) {
  const busy = recorder.addingAll || recorder.addingId !== undefined;
  const adding = recorder.addingId === row.id;
  return <li className={styles.recorderRow}>
    <div className={styles.recorderText}>
      <h3 className={styles.recorderName}>{row.name}</h3>
      <p className={styles.metaLine}>{row.meta}</p>
      {row.dateTime && <time dateTime={row.dateTime} className={styles.date}>{row.date}</time>}
    </div>
    <Button aria-label={row.addLabel} busy={adding} busyLabel={uiCopy.working}
      disabledReason={busy && !adding ? uiCopy.busyReason : undefined} onClick={() => recorder.add(row.id)}>
      {sessionsCopy.add}
    </Button>
  </li>;
}

export function RecorderOnlyList({ recorder }: { recorder: RecorderOnlyView }) {
  const headingId = useId();
  const busy = recorder.addingAll || recorder.addingId !== undefined;
  return <section className={styles.recorder} aria-labelledby={headingId}>
    <div className={styles.recorderHeader}>
      <h2 id={headingId} className={styles.recorderHeading} tabIndex={-1} data-session-focus="recorder">{recorder.heading}</h2>
      {recorder.rows.length > 0 && <Button busy={recorder.addingAll} busyLabel={uiCopy.working}
        disabledReason={busy && !recorder.addingAll ? uiCopy.busyReason : undefined} onClick={recorder.addAll}>{sessionsCopy.addAll}</Button>}
    </div>
    {recorder.status === "loading" && <p className={styles.stateText} role="status">{sessionsCopy.recorderLoading}</p>}
    {recorder.status === "error" && <div className={styles.recorderError}>
      <p className={styles.stateText}>{recorder.error}</p>
      <Button onClick={recorder.refresh}>{sessionsCopy.retry}</Button>
    </div>}
    {recorder.emptyText && <p className={styles.stateText}>{recorder.emptyText}</p>}
    {recorder.rows.length > 0 && <ul className={styles.recorderList}>
      {recorder.rows.map(row => <RecorderRow key={row.id} row={row} recorder={recorder} />)}
    </ul>}
    {recorder.result && <Notice tone={recorder.result.tone} live={recorder.result.tone === "error" ? "alert" : undefined}>{recorder.result.text}</Notice>}
  </section>;
}
