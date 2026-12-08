import React, { useState } from "react";
import { Link } from "react-router-dom";
import { routePath } from "../../app/routes";
import { useLibraryCatalogue } from "../../library/useLibraryCatalogue";
import { useRecorderSummary } from "../../recorder/useRecorder";
import type { RecorderSummary } from "../../recorder/useRecorder";
import { browserOnly } from "../../runtime";
import { replaceWarning } from "../../workspace/openSlot";
import { ReplaceConfirm } from "../../workspace/ReplaceConfirm";
import { useOpenSession } from "../../workspace/useOpenSession";
import { Button, StatusGlyph, uiCopy } from "../ui";
import { AnalyseFileCard } from "./AnalyseFileCard";
import { ProjectFooter } from "./ProjectFooter";
import { RecordCard } from "./RecordCard";
import { continueLine, entryCardOrder, entryCopy, libraryLine } from "./entryModel";
import styles from "./Home.module.scss";

const cardOrder = entryCardOrder(browserOnly);

const useRecording: () => RecorderSummary | undefined = browserOnly ? () => undefined : useRecorderSummary;

function useEntryLines() {
  const catalogue = useLibraryCatalogue();
  const recorder = useRecording();
  const { state, openInAnalyse, lastOpenedId } = useOpenSession();
  const [confirmId, setConfirmId] = useState<string>();
  const resume = continueLine({ recorder, lastOpenedId: lastOpenedId(), catalogue });
  const library = libraryLine(catalogue);
  const open = (id: string) => {
    if (replaceWarning(state, "open-library").kind === "none") openInAnalyse(id);
    else setConfirmId(id);
  };
  const confirmOpen = () => {
    const id = confirmId;
    setConfirmId(undefined);
    if (id) openInAnalyse(id);
  };
  return { resume, library, confirmId, open, confirmOpen, cancelOpen: () => setConfirmId(undefined) };
}

function EntryLines() {
  const { resume, library, confirmId, open, confirmOpen, cancelOpen } = useEntryLines();
  if (!resume && !library) return null;
  return <div className={styles.lines}>
    {resume && <div className={styles.line}>
      <p className={styles.lineText}>{resume.text}</p>
      <Button variant="secondary" onClick={() => open(resume.id)}>{entryCopy.openInAnalyse}</Button>
      {confirmId === resume.id && <div className={styles.confirm}>
        <ReplaceConfirm intent="open-library" onConfirm={confirmOpen} onCancel={cancelOpen} />
      </div>}
    </div>}
    {library && <div className={styles.line}>
      <p className={styles.lineText}>
        {library.kind === "error" && <><StatusGlyph tone="failed" className={styles.failGlyph} /> <strong>{uiCopy.errorLead}</strong> </>}
        {library.text}
      </p>
      <Link className={styles.action} to={routePath({ name: "sessions" })}>{entryCopy.goToSessions}</Link>
    </div>}
  </div>;
}

export function Home() {
  return <div className={styles.entry}>
    <h1 className={styles.heading} data-route-heading tabIndex={-1}>{entryCopy.heading}</h1>
    <div className={styles.cards}>
      {cardOrder.map(id => id === "record"
        ? <RecordCard key={id} className={styles.card} />
        : <AnalyseFileCard key={id} className={styles.card} />)}
    </div>
    <EntryLines />
    <ProjectFooter className={styles.footer} />
  </div>;
}
