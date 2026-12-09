import React from "react";
import { Link } from "react-router-dom";
import { routePath } from "../../app/routes";
import { Button, Notice, StorageChip, VisuallyHidden } from "../ui";
import { analyseCopy } from "../../analysis/analyseModel";
import type { HeaderMeta } from "../../analysis/analyseModel";
import { useComparisonSave } from "../../analysis/useAnalyseBanners";
import { ExportMenu } from "../../workspace/ExportMenu";
import canvasStyles from "./Canvas.module.scss";
import styles from "./AnalyseHeader.module.scss";

export interface AnalyseHeaderProps {
  meta?: HeaderMeta;
  phone: boolean;
  say(text: string): void;
}

function Breadcrumb({ meta, phone }: { meta: HeaderMeta; phone: boolean }) {
  const to = routePath({ name: "sessions", ...(meta.sessionsId ? { sessionId: meta.sessionsId } : {}) });
  return <nav className={styles.breadcrumb} aria-label={analyseCopy.breadcrumb}>
    {phone
      ? <Link to={to} className={styles.crumbLink}><span className={styles.crumbBack} aria-hidden="true">&lsaquo;</span><VisuallyHidden>{analyseCopy.sessions}: </VisuallyHidden>{meta.breadcrumb}</Link>
      : <><Link to={to} className={styles.crumbLink}>{analyseCopy.sessions}</Link>
        <span className={styles.crumbSeparator} aria-hidden="true">/</span>
        <span className={styles.crumbName} aria-current="page">{meta.breadcrumb}</span></>}
  </nav>;
}

function MetaLine({ meta }: { meta: HeaderMeta }) {
  const parts = [
    meta.game && <span key="game">{meta.game}</span>,
    meta.storage && (meta.storage.kind === "chip"
      ? <StorageChip key="storage" kind={meta.storage.storage} />
      : <span key="storage" className={styles.storageText}>{meta.storage.text}</span>),
    meta.rows && <span key="rows">{meta.rows}</span>,
    meta.lapSegments && <span key="laps">{meta.lapSegments}</span>,
  ].filter(Boolean);
  return <p className={styles.meta}>
    {parts.map((part, index) => <React.Fragment key={index}>
      {index > 0 && <span className={styles.separator} aria-hidden="true">-</span>}
      {part}
    </React.Fragment>)}
  </p>;
}

export function AnalyseHeader({ meta, phone, say }: AnalyseHeaderProps) {
  const save = useComparisonSave(say);
  return <header className={meta ? styles.header : undefined}>
    {meta && <div className={styles.top}>
      <Breadcrumb meta={meta} phone={phone} />
      <div className={styles.actions}>
        {meta.canSaveComparison && <Button variant="primary" busy={save.busy} busyLabel={analyseCopy.saving}
          onClick={save.run}>{analyseCopy.saveComparison}</Button>}
        {meta.exportId && <ExportMenu entryId={meta.exportId} align="end" />}
      </div>
    </div>}
    <h1 className={meta ? styles.heading : canvasStyles.routeHeading} data-route-heading tabIndex={-1}>{meta?.heading ?? analyseCopy.heading}</h1>
    {meta && <MetaLine meta={meta} />}
    {save.error && <Notice tone="error" live="alert">{save.error}</Notice>}
  </header>;
}
