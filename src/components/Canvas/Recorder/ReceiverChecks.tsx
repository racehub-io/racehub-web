import React, { useEffect, useId, useState } from "react";
import { Button, CheckStep, Disclosure, StatusGlyph, toneForCheck } from "../../ui";
import { checkName } from "../../../recorder/receiverChecks";
import type { CheckResult } from "../../../recorder/receiverChecks";
import { liveViewCopy } from "./useLiveView";
import type { ReceiverChecksModel } from "./useLiveView";
import styles from "./ReceiverChecks.module.scss";

function labelled(text: string): { label: string; rest: string } {
  const at = text.indexOf(": ");
  return at < 0 ? { label: "", rest: text } : { label: text.slice(0, at + 1), rest: text.slice(at + 2) };
}

function LabelledLine({ text }: { text: string }) {
  const { label, rest } = labelled(text);
  return <p className={styles.group}>{label && <strong>{label} </strong>}{rest}</p>;
}

function CheckItem({ item, retry }: { item: CheckResult; retry(): void }) {
  const next = item.nextAction === undefined ? undefined : item.id === "reachable"
    ? <Button variant="secondary" onClick={retry}>{item.nextAction}</Button>
    : <p className={styles.next}>{item.nextAction}</p>;
  return <li className={styles.item} data-check={item.id}>
    <CheckStep name={checkName(item.id)} state={item.state} text={item.text} proof={item.proof} nextAction={next} />
  </li>;
}

function useAttentionOpen(attention: boolean): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(attention);
  useEffect(() => {
    if (attention) setOpen(true);
  }, [attention]);
  return [open, setOpen];
}

export interface ReceiverChecksProps {
  model: ReceiverChecksModel;
  compact: boolean;
  listOpen?: boolean;
}

export function ReceiverChecks({ model, compact, listOpen = false }: ReceiverChecksProps) {
  const headingId = useId();
  const [open, setOpen] = useAttentionOpen(listOpen);
  const list = <ul className={styles.list} data-compact={compact || undefined}>
    {model.items.map(item => <CheckItem key={item.id} item={item} retry={model.retry} />)}
  </ul>;
  return <section className={styles.checks} data-compact={compact || undefined} aria-labelledby={headingId}>
    <h2 id={headingId} className={compact ? styles.hiddenHeading : styles.heading}>{liveViewCopy.receiver}</h2>
    <p className={styles.headline} data-tone={toneForCheck(model.headline.state)}>
      <StatusGlyph tone={toneForCheck(model.headline.state)} className={styles.glyph} />
      <span>{model.headline.text}</span>
    </p>
    {compact
      ? <Disclosure summary={liveViewCopy.checks} open={open} onOpenChange={setOpen} className={styles.disclosure}>{list}</Disclosure>
      : list}
    <Button variant="quiet" className={styles.help} onClick={model.openHelp}>{liveViewCopy.liveStatusHelp}</Button>
    {(model.lastRecording || model.receiverNow) && <div className={styles.history}>
      {model.lastRecording && <LabelledLine text={model.lastRecording} />}
      {model.receiverNow && <LabelledLine text={model.receiverNow} />}
    </div>}
  </section>;
}
