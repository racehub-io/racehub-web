import React, { ReactNode, useId } from "react";
import { cx } from "./helpers";
import { useControllableState } from "./useControllableState";
import styles from "./Disclosure.module.scss";

export interface DisclosureProps {
  summary: ReactNode;
  children: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?(open: boolean): void;
  headingLevel?: 2 | 3 | 4;
  keepMounted?: boolean;
  className?: string;
  summaryClassName?: string;
}

export function Disclosure({ summary, children, open: openProp, defaultOpen = false, onOpenChange, headingLevel,
  keepMounted = false, className, summaryClassName }: DisclosureProps) {
  const [open, setOpen] = useControllableState(openProp, defaultOpen, onOpenChange);
  const panelId = useId();
  const button = <button type="button" className={cx(styles.summary, summaryClassName)} aria-expanded={open}
    aria-controls={panelId} onClick={() => setOpen(!open)}>
    <svg className={styles.chevron} viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6 3.5L10.5 8 6 12.5" /></svg>
    <span className={styles.summaryText}>{summary}</span>
  </button>;
  const Heading = headingLevel ? (`h${headingLevel}` as "h2" | "h3" | "h4") : undefined;
  return <div className={cx(styles.disclosure, className)}>
    {Heading ? <Heading className={styles.heading}>{button}</Heading> : button}
    <div id={panelId} className={styles.panel} hidden={!open}>
      {(open || keepMounted) && children}
    </div>
  </div>;
}
