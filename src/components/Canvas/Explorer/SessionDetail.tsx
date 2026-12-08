import React, { ReactNode, useId } from "react";
import { Button, EmptyState, Notice, StorageChip } from "../../ui";
import { ExportMenu } from "../../../workspace/ExportMenu";
import { ReplaceConfirm } from "../../../workspace/ReplaceConfirm";
import { CompareSection } from "./CompareSection";
import { RemoveConfirm } from "./RemoveConfirm";
import { RenameForm } from "./RenameForm";
import { sessionsCopy } from "./sessionCopy";
import type { OpenRequest } from "./SessionRow";
import type { DetailView, SessionsView } from "./useSessionsView";
import styles from "./SessionDetail.module.scss";

export type DetailFrame = "column" | "sheet" | "page";

export interface SessionDetailProps {
  view: SessionsView;
  detail: DetailView;
  openRequest: OpenRequest;
  frame: DetailFrame;
}

function BackLink({ onBack }: { onBack(): void }) {
  return <Button variant="quiet" className={styles.back} onClick={onBack}>
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M10 3.5L5.5 8 10 12.5" /></svg>
    {sessionsCopy.back}
  </Button>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return <section className={styles.section} aria-labelledby={headingId}>
    <h3 id={headingId} className={styles.sectionHeading}>{title}</h3>
    {children}
  </section>;
}

function Parts({ parts }: { parts: NonNullable<DetailView["parts"]> }) {
  const headingId = useId();
  return <section className={styles.section} aria-labelledby={headingId}>
    <h3 id={headingId} className={styles.sectionHeading}>{sessionsCopy.parts}</h3>
    <div className={styles.tableScroll} role="region" aria-labelledby={headingId} tabIndex={0}>
      <table className={styles.table}>
        <thead><tr>
          <th scope="col">{sessionsCopy.partFile}</th><th scope="col">{sessionsCopy.partSize}</th><th scope="col">{sessionsCopy.partRows}</th>
        </tr></thead>
        <tbody>{parts.rows.map((part, index) => <tr key={`${index}-${part.name}`}>
          <td className={styles.fileName}>{part.name}</td><td>{part.size}</td><td>{part.rows}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className={styles.note}>{parts.note}</p>
  </section>;
}

function FilesCheck({ files }: { files: NonNullable<DetailView["files"]> }) {
  if (!files.text) return null;
  if (files.check === "checking") return <p className={styles.note} role="status">{files.text}</p>;
  return <Notice tone="warn" actions={<Button onClick={files.recheck}>{sessionsCopy.checkAgain}</Button>}>{files.text}</Notice>;
}

function Contents({ contents }: { contents: DetailView["contents"] }) {
  return <Section title={sessionsCopy.contents}>
    {contents.lines.map(line => <p key={line} className={styles.text}>{line}</p>)}
    {contents.status === "loading" && <p className={styles.note} role="status">{sessionsCopy.readingDetail}</p>}
    {contents.error && <Notice tone="error">{contents.error}</Notice>}
  </Section>;
}

function DetailState({ view, detail }: { view: SessionsView; detail: DetailView }) {
  if (detail.status === "loading") return <p className={styles.note} role="status">{sessionsCopy.loading}</p>;
  if (detail.status === "unavailable") {
    return <EmptyState status="error" title={view.library.error ?? sessionsCopy.readFailed}
      action={<Button onClick={view.library.retry}>{sessionsCopy.retry}</Button>} />;
  }
  return <EmptyState status="unavailable" title={sessionsCopy.missing} />;
}

function ReadyDetail({ view, detail, openRequest, frame }: SessionDetailProps) {
  const titleId = useId();
  const { entry, text } = detail;
  if (!entry || !text) return null;
  const { id } = detail;
  const renaming = view.rename.id === id;
  return <article className={styles.detail} aria-labelledby={frame === "sheet" ? undefined : titleId}>
    <header className={styles.header}>
      {frame !== "sheet" && <h2 id={titleId} className={styles.title} tabIndex={-1} data-session-focus="detail">{text.title}</h2>}
      <p className={styles.line}>{text.line}</p>
      <p className={styles.storageLine}><StorageChip kind={entry.storage} /><span>{text.format}</span></p>
      <p className={styles.note}>{text.dateNote}</p>
    </header>
    <div className={styles.actions} data-frame={frame}>
      <Button variant="primary" className={styles.openButton} data-session-focus="open" data-session-id={id}
        onClick={() => openRequest.request(id, "detail")}>{sessionsCopy.openInAnalyse}</Button>
      <ExportMenu entryId={entry.id} />
      {!renaming && <Button data-session-focus="rename" data-session-id={id} onClick={() => view.rename.start(id)}>{sessionsCopy.rename}</Button>}
    </div>
    {openRequest.pendingId === id && openRequest.origin === "detail"
      && <ReplaceConfirm intent="open-library" onConfirm={openRequest.confirm} onCancel={openRequest.cancel} />}
    {renaming && <RenameForm rename={view.rename} />}
    <Contents contents={detail.contents} />
    {detail.parts && <Parts parts={detail.parts} />}
    <Section title={sessionsCopy.storage}>
      <p className={styles.text}>{text.storageDetail}</p>
      {detail.files && <FilesCheck files={detail.files} />}
    </Section>
    {detail.compare && <CompareSection compare={detail.compare} />}
    <RemoveConfirm id={id} remove={view.remove} note={text.removeNote} />
  </article>;
}

export function SessionDetail(props: SessionDetailProps) {
  const { view, detail, frame } = props;
  return <div className={styles.frame} data-frame={frame}>
    {frame === "page" && <BackLink onBack={view.closeDetail} />}
    {detail.status === "ready" ? <ReadyDetail {...props} /> : <DetailState view={view} detail={detail} />}
  </div>;
}
