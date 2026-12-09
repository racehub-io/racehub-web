import React, { ReactNode } from "react";
import { Disclosure } from "./Disclosure";
import { StatusGlyph } from "./StatusBadge";
import { CheckStepState, cx, toneForCheck } from "./helpers";
import styles from "./CheckStep.module.scss";

export interface CheckStepProps {
  state: CheckStepState;
  name?: string;
  text: string;
  nextAction?: ReactNode;
  proof?: ReadonlyArray<string>;
  children?: ReactNode;
  defaultOpen?: boolean;
  className?: string;
}

export function CheckStep({ state, name, text, nextAction, proof = [], children, defaultOpen, className }: CheckStepProps) {
  const tone = toneForCheck(state);
  const summary = <>
    <StatusGlyph tone={tone} className={styles.glyph} />
    <span className={styles.text}>{name && <span className={styles.name}>{`${name} - `}</span>}{text}</span>
  </>;
  return <div className={cx(styles.step, className)} data-tone={tone}>
    {proof.length || children
      ? <Disclosure summary={summary} defaultOpen={defaultOpen}>
        {proof.length > 0 && <ul className={styles.proof}>{proof.map(line => <li key={line}>{line}</li>)}</ul>}
        {children}
      </Disclosure>
      : <p className={styles.plain}>{summary}</p>}
    {nextAction && <div className={styles.action}>{nextAction}</div>}
  </div>;
}
