import React, { useId } from "react";
import { Button, Notice, StatusGlyph, uiCopy } from "../../ui";
import type { PartsChoice, PartsReview } from "../../../library/importChecks";
import styles from "./ImportDialog.module.scss";

export interface MultipartCheckProps {
  view: PartsReview;
  onChoose(choice: PartsChoice): void;
  onCancel(): void;
}

export function MultipartCheck({ view, onChoose, onCancel }: MultipartCheckProps) {
  const titleId = useId();
  return <section className={styles.parts} aria-labelledby={titleId}>
    <h3 id={titleId} className={styles.partsTitle} tabIndex={-1} data-import-focus>{view.title}</h3>
    <ul className={styles.partList}>
      {view.parts.map((part, index) => <li key={`${index}-${part.name}`} className={styles.part}>
        <span className={styles.partName}>{part.copy && <StatusGlyph tone="warn" className={styles.copyGlyph} />}{part.name}</span>
        <span className={styles.partSize}>{part.size}</span>
      </li>)}
    </ul>
    {view.issues.map((issue, index) => <Notice key={`${index}-${issue.text}`} tone={issue.severity === "block" ? "error" : "warn"}>{issue.text}</Notice>)}
    <p className={styles.note}>{view.note}</p>
    <div className={styles.actions}>
      {view.actions.map((action, index) => <Button key={action.choice} variant={index === 0 ? "primary" : "secondary"}
        onClick={() => onChoose(action.choice)}>{action.label}</Button>)}
      <Button onClick={onCancel}>{uiCopy.cancel}</Button>
    </div>
  </section>;
}
