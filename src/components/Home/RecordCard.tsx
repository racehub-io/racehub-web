import React, { ReactNode, useId, useMemo } from "react";
import { Link } from "react-router-dom";
import { openHelp } from "../../app/help";
import { routePath } from "../../app/routes";
import { useNow } from "../../app/useNow";
import { useRecorderActions, useRecorderSnapshot, useRecorderSummary } from "../../recorder/useRecorder";
import { browserOnly } from "../../runtime";
import { Button, CheckStep, StatusGlyph } from "../ui";
import { cx } from "../ui/helpers";
import { entryCopy, recordCardView } from "./entryModel";
import type { RecordCardView } from "./entryModel";
import styles from "./RecordCard.module.scss";

function useRecordCard() {
  const snapshot = useRecorderSnapshot();
  const summary = useRecorderSummary();
  const now = useNow();
  const { retry } = useRecorderActions();
  const view = useMemo(() => recordCardView(snapshot, summary, now), [snapshot, summary, now]);
  return { view, retry };
}

function CardFrame({ className, children }: { className?: string; children: ReactNode }) {
  const titleId = useId();
  return <section className={cx(styles.card, className)} aria-labelledby={titleId}>
    <h2 id={titleId} className={styles.title}>{entryCopy.recordTitle}</h2>
    <p className={styles.lead}>{entryCopy.recordLead}</p>
    {children}
  </section>;
}

function GoToLive() {
  return <Link className={styles.action} to={routePath({ name: "live" })}>{entryCopy.goToLive}</Link>;
}

function RecorderState({ view, retry }: { view: Exclude<RecordCardView, { kind: "pages" }>; retry(): void }) {
  const receiverId = useId();
  switch (view.kind) {
    case "idle":
      return <>
        <p id={receiverId} className={styles.receiver}>{view.receiver}</p>
        <ul className={styles.checks} aria-labelledby={receiverId}>
          {view.checks.map(check => <li key={check.id}><CheckStep state={check.state} text={check.text} /></li>)}
        </ul>
        <p className={styles.state}>{view.text}</p>
        <div className={styles.actions}><GoToLive /></div>
      </>;
    case "checking":
      return <>
        <CheckStep state={view.check.state} text={view.check.text} />
        <div className={styles.actions}><GoToLive /></div>
      </>;
    case "unreachable":
      return <>
        <CheckStep state={view.check.state} text={view.check.text} />
        <div className={styles.actions}>
          <Button variant="secondary" onClick={retry}>{entryCopy.retry}</Button>
          <GoToLive />
        </div>
      </>;
    case "unreachable-recording":
      return <>
        <p className={styles.line} data-tone="warn"><StatusGlyph tone="warn" className={styles.glyph} /><span>{view.text}</span></p>
        <div className={styles.actions}>
          <Button variant="secondary" onClick={retry}>{entryCopy.retry}</Button>
          <GoToLive />
        </div>
      </>;
    case "recording":
      return <>
        <p className={styles.line} data-tone="rec"><StatusGlyph tone="recording" className={styles.glyph} /><span>{view.text}</span></p>
        {view.pending && <p className={styles.line}><StatusGlyph tone="saving" className={styles.glyph} /><span>{view.pending}</span></p>}
        <div className={styles.actions}><GoToLive /></div>
      </>;
  }
}

function LocalRecordCard({ className }: { className?: string }) {
  const { view, retry } = useRecordCard();
  return <CardFrame className={className}>
    {view.kind !== "pages" && <RecorderState view={view} retry={retry} />}
  </CardFrame>;
}

function PagesRecordCard({ className }: { className?: string }) {
  return <CardFrame className={className}>
    <p className={styles.state}>{entryCopy.pagesRecord}</p>
    <div className={styles.actions}>
      <Button variant="secondary" onClick={() => openHelp("get-started")}>{entryCopy.setUp}</Button>
    </div>
  </CardFrame>;
}

export function RecordCard({ className }: { className?: string }) {
  return browserOnly ? <PagesRecordCard className={className} /> : <LocalRecordCard className={className} />;
}
