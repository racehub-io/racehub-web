import React, { useEffect, useId, useRef } from "react";
import { openHelp } from "../../../app/help";
import { Button, DropZone, Notice, ProgressBar, Select, Sheet, uiCopy, useEscapeLayer } from "../../ui";
import { useConfirmFocus } from "../../ui/useConfirmFocus";
import { MultipartCheck } from "./MultipartCheck";
import { sessionsCopy } from "./sessionCopy";
import type { ConflictDecision, ImportView } from "./useSessionsView";
import styles from "./ImportDialog.module.scss";

export interface ImportDialogProps { importer: ImportView; variant: "bottom" | "full" }

function useStageFocus(stage: ImportView["stage"]) {
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const body = bodyRef.current;
      const current = document.activeElement;
      if (!body || (current && current !== document.body && current.isConnected)) return;
      (body.querySelector<HTMLElement>("[data-import-focus]") ?? body.querySelector<HTMLElement>("button"))?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [stage]);
  return bodyRef;
}

function SameIdPrompt({ text, resolve }: { text: string; resolve(decision: ConflictDecision): void }) {
  const messageId = useId();
  const { cancelRef } = useConfirmFocus();
  useEscapeLayer(true, () => resolve("cancel"));
  return <div role="group" aria-labelledby={messageId} className={styles.conflict}>
    <p id={messageId} className={styles.conflictText}>{text}</p>
    <div className={styles.actions}>
      <Button variant="primary" onClick={() => resolve("replace")}>{sessionsCopy.replace}</Button>
      <Button onClick={() => resolve("keep-both")}>{sessionsCopy.keepBoth}</Button>
      <Button ref={cancelRef} onClick={() => resolve("cancel")}>{uiCopy.cancel}</Button>
    </div>
  </div>;
}

function Progress({ importer }: { importer: ImportView }) {
  return <div className={styles.progress} tabIndex={-1} data-import-focus>
    <ProgressBar label={importer.progress ?? uiCopy.working} value={importer.progressPart?.value} max={importer.progressPart?.max} />
    {importer.stage === "importing" && !importer.conflict && <Button onClick={importer.cancel}>{uiCopy.cancel}</Button>}
  </div>;
}

function Chooser({ importer }: { importer: ImportView }) {
  return <>
    {importer.busy
      ? <Progress importer={importer} />
      : <DropZone onFiles={importer.choose} accept={sessionsCopy.accept} multiple />}
    {importer.error && <Notice tone="error" live="alert">{importer.error}</Notice>}
    {importer.conflict && <SameIdPrompt text={importer.conflict.text} resolve={importer.conflict.resolve} />}
    {importer.info && <Notice>{importer.info}</Notice>}
    <p className={styles.formats}>{sessionsCopy.formats}</p>
    {!importer.busy && <Select label={sessionsCopy.gameLabel} options={importer.simulatorOptions} value={importer.simulator}
      onChange={event => importer.setSimulator(event.currentTarget.value)} className={styles.game} />}
    <Button variant="quiet" className={styles.help} onClick={() => openHelp("files")}>
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.2" />
        <path d="M6.3 6.2a1.8 1.8 0 1 1 2.6 1.6c-.6.3-.9.7-.9 1.3v.3" /><circle className={styles.dot} cx="8" cy="11.4" r=".8" /></svg>
      {sessionsCopy.formatsHelp}
    </Button>
  </>;
}

export function ImportDialog({ importer, variant }: ImportDialogProps) {
  const bodyRef = useStageFocus(importer.stage);
  return <Sheet open={importer.open} onClose={importer.close} title={sessionsCopy.importTitle} variant={variant}>
    <div ref={bodyRef} className={styles.body}>
      {importer.multipart
        ? <MultipartCheck view={importer.multipart} onChoose={importer.confirmParts} onCancel={importer.cancel} />
        : <Chooser importer={importer} />}
    </div>
  </Sheet>;
}
