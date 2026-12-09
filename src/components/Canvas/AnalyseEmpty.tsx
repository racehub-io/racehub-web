import React from "react";
import { Link } from "react-router-dom";
import { formatDateTime, gameName } from "../../app/format";
import { routePath } from "../../app/routes";
import { useLibraryCatalogue } from "../../library/useLibraryCatalogue";
import { browserOnly } from "../../runtime";
import { openSlotStatusText } from "../../workspace/openSlot";
import type { OpenSlotState } from "../../workspace/openSlot";
import { useOpenSession } from "../../workspace/useOpenSession";
import { Button, EmptyState, Notice } from "../ui";
import { analyseCopy, recentSessions, sentence } from "../../analysis/analyseModel";
import styles from "./Canvas.module.scss";

function SessionsLink() {
  return <Link className={styles.actionLink} to={routePath({ name: "sessions" })}>{analyseCopy.goToSessions}</Link>;
}

function RecentSessions() {
  const { entries, status, error } = useLibraryCatalogue();
  const { openInAnalyse, lastOpenedId } = useOpenSession();
  const recent = recentSessions(entries, lastOpenedId());
  return <section className={styles.recent} aria-labelledby="analyse-recent">
    <h2 id="analyse-recent" className={styles.sectionTitle}>{analyseCopy.recent}</h2>
    {status === "loading" && <p className={styles.muted}>{analyseCopy.readingLibrary}</p>}
    {status === "error" && <Notice tone="error">{error}</Notice>}
    {status === "ready" && !recent.length && <p className={styles.muted}>{analyseCopy.noRecent}</p>}
    {recent.length > 0 && <ul className={styles.recentList}>
      {recent.map(entry => <li key={entry.id} className={styles.recentItem}>
        <div className={styles.recentText}>
          <span className={styles.recentName}>{entry.name}</span>
          <span className={styles.muted}>{[gameName(entry.simulator), entry.trackName || analyseCopy.trackNotRecorded,
            formatDateTime(entry.createdAt)].join(" - ")}</span>
        </div>
        <Button variant="secondary" aria-label={`${analyseCopy.openInAnalyse}: ${entry.name}`}
          onClick={() => openInAnalyse(entry.id)}>{analyseCopy.openInAnalyse}</Button>
      </li>)}
    </ul>}
  </section>;
}

function useOpeningName(state: OpenSlotState): string | undefined {
  const { entries } = useLibraryCatalogue();
  return state.status === "opening" ? entries.find(entry => entry.id === state.id)?.name : undefined;
}

export function AnalyseEmpty({ state }: { state: OpenSlotState }) {
  const openingName = useOpeningName(state);
  const text = openSlotStatusText(state);
  return <>
    {state.status === "empty" && <>
      <EmptyState title={analyseCopy.noSession} action={<SessionsLink />}><p>{analyseCopy.noSessionDetail}</p></EmptyState>
      <RecentSessions />
    </>}
    {state.status === "opening" && <EmptyState status="loading"
      title={openingName ? analyseCopy.opening(openingName) : analyseCopy.openingUnnamed} />}
    {state.status === "error" && <Notice tone="error" live="alert" title={sentence(state.message)}
      actions={<SessionsLink />} />}
    {state.status !== "empty" && state.status !== "opening" && state.status !== "error" && text &&
      <EmptyState status="unavailable" title={text} action={<span className={styles.actionRow}>
        {state.status === "preview-gone" && !browserOnly && <Link className={styles.actionLink} to={routePath({ name: "live" })}>{analyseCopy.goToLive}</Link>}
        <SessionsLink />
      </span>} />}
  </>;
}
