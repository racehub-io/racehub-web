import React, { useId } from "react";
import { Button, Notice, uiCopy } from "../../ui";
import { ReplaceConfirm } from "../../../workspace/ReplaceConfirm";
import { sessionsCopy } from "./sessionCopy";
import type { CompareView } from "./useSessionsView";
import styles from "./SessionDetail.module.scss";

export function CompareSection({ compare }: { compare: CompareView }) {
  const headingId = useId();
  const { eligibility } = compare;
  return <section className={styles.section} aria-labelledby={headingId}>
    <h3 id={headingId} className={styles.sectionHeading}>{sessionsCopy.compare}</h3>
    {eligibility.eligible
      ? <div className={styles.actions}>
        <Button busy={compare.busy} busyLabel={uiCopy.working} onClick={compare.run}>{compare.label}</Button>
      </div>
      : <p className={styles.text}>{eligibility.reason}</p>}
    {compare.pending && <ReplaceConfirm intent="open-comparison" onConfirm={compare.confirm} onCancel={compare.cancel} />}
    {compare.error && <Notice tone="error" live="alert">{compare.error}</Notice>}
  </section>;
}
