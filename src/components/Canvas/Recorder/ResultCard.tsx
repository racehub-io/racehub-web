import React, { useId } from "react";
import { Button, Notice, StatusGlyph, toneForNotice, uiCopy } from "../../ui";
import { ReplaceConfirm } from "../../../workspace/ReplaceConfirm";
import { resultActionLabels } from "./liveState";
import type { ResultAction } from "./liveState";
import type { ReplaceModel, ResultModel } from "./useLiveView";
import styles from "./ResultCard.module.scss";

function ResultButton({ action, model }: { action: ResultAction; model: ResultModel }) {
  const label = resultActionLabels[action];
  switch (action) {
    case "show-in-sessions":
      return <Button variant="secondary" onClick={model.showInSessions}>{label}</Button>;
    case "open-in-analyse":
      return <Button variant="secondary" onClick={model.openInAnalyse}>{label}</Button>;
    case "add-from-recorder":
      return <Button variant="secondary" busy={model.adding} busyLabel={uiCopy.working} onClick={model.addFromRecorder}>{label}</Button>;
  }
}

export interface ResultCardProps {
  model: ResultModel;
  replace?: ReplaceModel;
}

export function ResultCard({ model, replace }: ResultCardProps) {
  const headingId = useId();
  const glyph = toneForNotice(model.tone);
  return <section className={styles.card} data-tone={model.tone} aria-labelledby={headingId} data-result={model.kind}>
    <h2 id={headingId} ref={model.headingRef} tabIndex={-1} className={styles.heading}>
      {glyph && <StatusGlyph tone={glyph} className={styles.glyph} />}
      <span>{model.heading}</span>
    </h2>
    <p className={styles.text}>{model.text}</p>
    {model.counters && <p className={styles.counters}>{model.counters}</p>}
    {model.addError && <Notice tone="error" live="alert">{model.addError}</Notice>}
    {model.actions.length > 0 && <div className={styles.actions}>
      {model.actions.map(action => <ResultButton key={action} action={action} model={model} />)}
    </div>}
    {replace?.intent === "open-library" && <div className={styles.confirm}>
      <ReplaceConfirm intent={replace.intent} onConfirm={replace.onConfirm} onCancel={replace.onCancel} />
    </div>}
  </section>;
}
