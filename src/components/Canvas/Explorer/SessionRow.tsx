import React, { useId } from "react";
import { Button, StorageChip } from "../../ui";
import type { RovingIndex } from "../../ui";
import { joinIds } from "../../ui/helpers";
import { ReplaceConfirm } from "../../../workspace/ReplaceConfirm";
import { sessionsCopy } from "./sessionCopy";
import type { SessionRowView } from "./sessionCopy";
import styles from "./SessionList.module.scss";

export type OpenOrigin = "row" | "detail";
export interface OpenRequest { pendingId?: string; origin: OpenOrigin; request(id: string, origin: OpenOrigin): void; confirm(): void; cancel(): void }

export interface SessionRowProps {
  row: SessionRowView;
  index: number;
  roving: RovingIndex;
  onSelect(id: string): void;
  openRequest: OpenRequest;
}

export function SessionRow({ row, index, roving, onSelect, openRequest }: SessionRowProps) {
  const lineId = useId();
  const factsId = useId();
  const newId = useId();
  const tabIndex = index === roving.focusIndex ? 0 : -1;
  const confirming = openRequest.pendingId === row.id && openRequest.origin === "row";
  return <li className={styles.row} data-selected={row.selected || undefined}>
    <h3 className={styles.name}>
      <button ref={roving.itemRef(index)} type="button" className={styles.rowButton} tabIndex={tabIndex}
        aria-current={row.selected ? "true" : undefined} aria-describedby={joinIds(row.isNew && newId, lineId, factsId)}
        data-session-focus="row" data-session-id={row.id}
        onFocus={() => roving.setFocusIndex(index)} onClick={() => onSelect(row.id)}>{row.name}</button>
      {row.isNew && <span id={newId} className={styles.newMark}>{sessionsCopy.newMark}</span>}
    </h3>
    <p id={lineId} className={styles.rowLine}>{row.meta}</p>
    <p id={factsId} className={styles.rowFacts}>
      <StorageChip kind={row.storage} />
      <time dateTime={row.dateTime} className={styles.date}>{row.date}</time>
    </p>
    <div className={styles.rowActions}>
      <Button tabIndex={tabIndex} aria-label={row.openLabel} onClick={() => openRequest.request(row.id, "row")}>
        {sessionsCopy.openInAnalyse}
      </Button>
    </div>
    {confirming && <div className={styles.rowConfirm}>
      <ReplaceConfirm intent="open-library" onConfirm={openRequest.confirm} onCancel={openRequest.cancel} />
    </div>}
  </li>;
}
