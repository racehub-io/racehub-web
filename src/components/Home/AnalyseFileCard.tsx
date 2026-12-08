import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { announce } from "../../app/announce";
import { openHelp } from "../../app/help";
import { announceDue, conflictText, fileLabel, partsReview, planImport, progressValue } from "../../library/importChecks";
import type { PartsChoice, PartsReview } from "../../library/importChecks";
import { importFiles, selectedFile } from "../../library/importService";
import { browserOnly } from "../../runtime";
import { replaceWarning } from "../../workspace/openSlot";
import { ReplaceConfirm } from "../../workspace/ReplaceConfirm";
import { useOpenSession } from "../../workspace/useOpenSession";
import { Button, DropZone, Notice, ProgressBar, uiCopy, useEscapeLayer } from "../ui";
import { cx } from "../ui/helpers";
import { useConfirmFocus } from "../ui/useConfirmFocus";
import { useLatest } from "../ui/useLatest";
import { entryCopy, importAccept, importStartText, inLibraryText, lateCancelText, replacedText } from "./entryModel";
import styles from "./AnalyseFileCard.module.scss";

type ConflictChoice = "replace" | "keep-both" | "cancel";

interface Imported { id: string; name: string }

type Phase =
  | { kind: "idle"; error?: string; info?: string; imported?: Imported }
  | { kind: "review"; files: File[]; review: PartsReview }
  | { kind: "importing"; progress: string; conflict?: string }
  | { kind: "confirm"; imported: Imported };

function failureText(failure: unknown): string {
  return failure instanceof Error && failure.message ? failure.message : "The session operation failed.";
}

async function readReview(files: File[]): Promise<PartsReview | undefined> {
  try {
    const review = partsReview(planImport(await Promise.all(files.map(selectedFile))));
    return review?.blocked ? undefined : review;
  } catch {
    return undefined;
  }
}

function useAnalyseFile() {
  const { state, openInAnalyse } = useOpenSession();
  const slot = useLatest(state);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const latestPhase = useLatest(phase);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(true);
  const controller = useRef<AbortController>();
  const resolveConflict = useRef<(choice: ConflictChoice) => void>();

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
      resolveConflict.current?.("cancel");
    };
  }, []);

  const focusTitle = useCallback(() => requestAnimationFrame(() => titleRef.current?.focus()), []);
  const showInfo = useCallback((info: string, imported?: Imported) => {
    announce(info);
    setPhase({ kind: "idle", info, imported });
    focusTitle();
  }, [focusTitle]);

  const open = useCallback((imported: Imported) => {
    if (replaceWarning(slot.current, "open-library").kind === "none") openInAnalyse(imported.id);
    else setPhase({ kind: "confirm", imported });
  }, [openInAnalyse, slot]);

  const run = useCallback(async (files: File[], checked: boolean) => {
    const abort = new AbortController();
    controller.current = abort;
    const start = importStartText(fileLabel(files.map(file => file.name)));
    let announcedAt = Date.now();
    announce(start);
    setPhase({ kind: "importing", progress: start });
    try {
      const review = checked ? undefined : await readReview(files);
      if (!mounted.current) return;
      if (review && !abort.signal.aborted) {
        setPhase({ kind: "review", files, review });
        return;
      }
      const outcome = abort.signal.aborted ? { kind: "cancelled" as const } : await importFiles(files, {
        signal: abort.signal,
        onProgress: progress => {
          if (!mounted.current) return;
          setPhase(current => current.kind === "importing" ? { ...current, progress } : current);
          const now = Date.now();
          if (!announceDue(announcedAt, now)) return;
          announcedAt = now;
          announce(progress);
        },
        onConflict: existing => new Promise<ConflictChoice>(resolve => {
          resolveConflict.current = resolve;
          setPhase(current => current.kind === "importing" ? { ...current, conflict: existing.name } : current);
        }),
      });
      if (!mounted.current) return;
      if (outcome.kind === "cancelled" || abort.signal.aborted) {
        if (outcome.kind === "imported") showInfo(lateCancelText(outcome.name));
        else {
          setPhase({ kind: "idle" });
          focusTitle();
        }
        return;
      }
      const imported = { id: outcome.id, name: outcome.name };
      if (outcome.replaced && outcome.format === "parquet") {
        showInfo(replacedText(outcome.storageChanged ?? "browser-copy"), imported);
        return;
      }
      setPhase({ kind: "idle" });
      open(imported);
    } catch (failure) {
      if (mounted.current) setPhase({ kind: "idle", error: failureText(failure) });
    } finally {
      if (controller.current === abort) controller.current = undefined;
      resolveConflict.current = undefined;
    }
  }, [open, showInfo, focusTitle]);

  const onFiles = (files: File[]) => {
    if (phase.kind !== "importing") void run(files, false);
  };
  const chooseParts = (choice: PartsChoice) => {
    if (phase.kind !== "review") return;
    const { files, review } = phase;
    void run(choice === "all" ? files : files.filter(file => !review.copies.includes(file.name)), true);
  };
  const cancelParts = () => {
    setPhase({ kind: "idle" });
    focusTitle();
  };
  const confirmReplace = () => {
    const current = latestPhase.current;
    if (current.kind !== "confirm") return;
    setPhase({ kind: "idle" });
    openInAnalyse(current.imported.id);
  };
  const cancelReplace = () => {
    if (phase.kind !== "confirm") return;
    announce(inLibraryText(phase.imported.name));
    setPhase({ kind: "idle", info: inLibraryText(phase.imported.name), imported: phase.imported });
  };
  const cancelImport = () => controller.current?.abort();
  const chooseConflict = (choice: ConflictChoice) => {
    const resolve = resolveConflict.current;
    resolveConflict.current = undefined;
    setPhase(current => current.kind === "importing" ? { kind: "importing", progress: current.progress } : current);
    focusTitle();
    resolve?.(choice);
  };
  return { phase, titleRef, onFiles, open, chooseParts, cancelParts, confirmReplace, cancelReplace, cancelImport, chooseConflict };
}

function ConflictConfirm({ name, onChoose }: { name: string; onChoose(choice: ConflictChoice): void }) {
  const messageId = useId();
  const { cancelRef } = useConfirmFocus();
  useEscapeLayer(true, () => onChoose("cancel"));
  return <div role="group" aria-labelledby={messageId} className={styles.confirm}>
    <p id={messageId} className={styles.message}>{conflictText(name)}</p>
    <div className={styles.buttons}>
      <Button variant="primary" onClick={() => onChoose("replace")}>{entryCopy.replace}</Button>
      <Button variant="secondary" onClick={() => onChoose("keep-both")}>{entryCopy.keepBoth}</Button>
      <Button ref={cancelRef} variant="secondary" onClick={() => onChoose("cancel")}>{uiCopy.cancel}</Button>
    </div>
  </div>;
}

function PartsCheck({ review, onChoose, onCancel }: { review: PartsReview; onChoose(choice: PartsChoice): void; onCancel(): void }) {
  const titleId = useId();
  const issuesId = useId();
  const { cancelRef } = useConfirmFocus();
  useEscapeLayer(true, onCancel);
  return <div role="group" aria-labelledby={titleId} aria-describedby={review.issues.length ? issuesId : undefined} className={styles.confirm}>
    <p id={titleId} className={styles.partsTitle}>{review.title}</p>
    <ul className={styles.parts}>
      {review.parts.map(part => <li key={part.name} className={styles.part}>
        <span className={styles.message}>{part.name}</span>
        <span className={styles.size}>{part.size}</span>
      </li>)}
    </ul>
    {review.issues.length > 0 && <Notice tone="warn" id={issuesId}>{review.issues.map(issue => <p key={issue.text}>{issue.text}</p>)}</Notice>}
    <p className={styles.note}>{review.note}</p>
    <div className={styles.buttons}>
      {review.actions.map((action, index) => <Button key={action.choice} variant={index ? "secondary" : "primary"}
        onClick={() => onChoose(action.choice)}>{action.label}</Button>)}
      <Button ref={cancelRef} variant="secondary" onClick={onCancel}>{uiCopy.cancel}</Button>
    </div>
  </div>;
}

function ImportedNotice({ text, imported, onOpen }: { text: string; imported?: Imported; onOpen(imported: Imported): void }) {
  return <Notice tone="info"
    actions={imported && <Button variant="secondary" onClick={() => onOpen(imported)}>{entryCopy.openInAnalyse}</Button>}>
    {text}
  </Notice>;
}

function ImportProgress({ phase, onCancel, onChoose }: {
  phase: Extract<Phase, { kind: "importing" }>; onCancel(): void; onChoose(choice: ConflictChoice): void;
}) {
  const part = progressValue(phase.progress);
  return <div className={styles.progress}>
    <ProgressBar label={phase.progress} value={part?.value} max={part?.max} />
    {phase.conflict === undefined
      ? <div className={styles.buttons}><Button variant="secondary" onClick={onCancel}>{uiCopy.cancel}</Button></div>
      : <ConflictConfirm name={phase.conflict} onChoose={onChoose} />}
  </div>;
}

export function AnalyseFileCard({ className }: { className?: string }) {
  const { phase, titleRef, onFiles, open, chooseParts, cancelParts, confirmReplace, cancelReplace, cancelImport, chooseConflict } = useAnalyseFile();
  const titleId = useId();
  return <section className={cx(styles.card, className)} aria-labelledby={titleId}>
    <h2 id={titleId} ref={titleRef} tabIndex={-1} className={styles.title}>{entryCopy.analyseTitle}</h2>
    <p className={styles.lead}>{entryCopy.analyseLead}</p>
    <DropZone onFiles={onFiles} accept={importAccept} unavailableReason={phase.kind === "importing" ? uiCopy.busyReason : undefined}
      busyPrompt={uiCopy.importing} chooseVariant={browserOnly ? "primary" : "secondary"}
      progress={phase.kind === "importing" ? <ImportProgress phase={phase} onCancel={cancelImport} onChoose={chooseConflict} /> : undefined}>
      <p>{entryCopy.partsHint}</p>
    </DropZone>
    {phase.kind === "review" && <PartsCheck review={phase.review} onChoose={chooseParts} onCancel={cancelParts} />}
    {phase.kind === "confirm" && <ReplaceConfirm intent="open-library" onConfirm={confirmReplace} onCancel={cancelReplace} />}
    {phase.kind === "idle" && phase.error && <Notice tone="error" live="alert"
      actions={<Button variant="quiet" onClick={() => openHelp("files")}>{entryCopy.fileFormats}</Button>}>
      {phase.error}
    </Notice>}
    {phase.kind === "idle" && phase.info && <ImportedNotice text={phase.info} imported={phase.imported} onOpen={open} />}
  </section>;
}
