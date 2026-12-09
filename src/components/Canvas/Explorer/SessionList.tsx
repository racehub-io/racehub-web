import React, { KeyboardEvent, useEffect, useId } from "react";
import { Link } from "react-router-dom";
import { openHelp } from "../../../app/help";
import { routePath } from "../../../app/routes";
import { Button, Disclosure, EmptyState, Notice, SearchField, Select, VisuallyHidden, useRovingIndex } from "../../ui";
import type { RovingIndex } from "../../ui";
import { RecorderOnlyList } from "./RecorderOnlyList";
import { RecordingNowRow } from "./RecordingNowRow";
import { SessionRow } from "./SessionRow";
import type { OpenRequest } from "./SessionRow";
import { sessionsCopy } from "./sessionCopy";
import { filterCopy } from "./sessionFilters";
import type { SessionRowView } from "./sessionCopy";
import { useRecordingNow } from "./useSessionsView";
import type { FilterView, SessionsView } from "./useSessionsView";
import styles from "./SessionList.module.scss";

export interface SessionListProps { view: SessionsView; openRequest: OpenRequest; compact: boolean }

const listKeys = new Set(["ArrowDown", "ArrowUp", "Home", "End"]);

export function sessionTarget(kind: string, id?: string): HTMLElement | null {
  const owner = id === undefined ? "" : `[data-session-id="${CSS.escape(id)}"]`;
  return document.querySelector<HTMLElement>(`[data-session-focus="${kind}"]${owner}`);
}

function useListFocus(rows: SessionRowView[]): { roving: RovingIndex; onKeyDown(event: KeyboardEvent<HTMLElement>): void } {
  const selectedIndex = rows.findIndex(row => row.selected);
  const roving = useRovingIndex(rows.length, Math.max(0, selectedIndex));
  const { setFocusIndex } = roving;
  useEffect(() => {
    if (selectedIndex >= 0) setFocusIndex(selectedIndex);
  }, [selectedIndex, setFocusIndex]);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!(event.target instanceof HTMLElement) || event.target.dataset.sessionFocus !== "row" || !listKeys.has(event.key)) return;
    roving.onKeyDown(event);
  };
  return { roving, onKeyDown };
}

function goToRecorderList(view: SessionsView) {
  view.recorder?.refresh();
  sessionTarget("recorder")?.focus();
}

function clearAndFocus(clear: () => void) {
  clear();
  sessionTarget("search")?.focus();
}

function FilterSelects({ filters }: { filters: FilterView }) {
  return <>
    <Select label={filterCopy.game} options={filters.gameOptions} value={filters.value.game}
      onChange={event => filters.setGame(event.currentTarget.value)} className={styles.filterSelect} />
    <Select label={filterCopy.storage} options={filters.storageOptions} value={filters.value.storage}
      onChange={event => filters.setStorage(event.currentTarget.value)} className={styles.filterSelect} />
    <Select label={filterCopy.sort} options={filters.sortOptions} value={filters.value.sort}
      onChange={event => filters.setSort(event.currentTarget.value)} className={styles.filterSelect} />
  </>;
}

function Toolbar({ filters, compact }: { filters: FilterView; compact: boolean }) {
  return <div className={styles.toolbar} data-compact={compact || undefined}>
    <SearchField label={filterCopy.search} placeholder={filterCopy.searchPlaceholder} value={filters.value.query}
      onChange={event => filters.setQuery(event.currentTarget.value)} className={styles.search} data-shortcut-search data-session-focus="search" />
    {compact
      ? <Disclosure summary={filterCopy.filters} className={styles.filters}><div className={styles.selects}><FilterSelects filters={filters} /></div></Disclosure>
      : <div className={styles.selects}><FilterSelects filters={filters} /></div>}
    <p className={styles.count} aria-live="polite">{filters.countText}</p>
  </div>;
}

function NoMatch({ filters }: { filters: FilterView }) {
  return <div className={styles.state}>
    <p className={styles.stateText}>{filters.noMatchText}</p>
    <div className={styles.stateActions}>
      {filters.value.query.trim() && <Button onClick={() => clearAndFocus(filters.clearSearch)}>{filterCopy.clearSearch}</Button>}
      {(filters.value.game !== "all" || filters.value.storage !== "all")
        && <Button onClick={() => clearAndFocus(filters.clearFilters)}>{filterCopy.clearFilters}</Button>}
    </div>
  </div>;
}

function EmptyLibrary({ view }: { view: SessionsView }) {
  const recordingNow = useRecordingNow();
  if (view.mode === "pages") {
    return <EmptyState title={sessionsCopy.emptyPagesTitle} action={<Button variant="primary" onClick={view.importer.openDialog}>{sessionsCopy.importFiles}</Button>}>
      <p>{sessionsCopy.emptyPagesText}</p>
      <p>{sessionsCopy.emptyPagesRecord} <Button variant="quiet" className={styles.helpLink} onClick={() => openHelp("get-started")}>{sessionsCopy.setupHelp}</Button></p>
    </EmptyState>;
  }
  return <EmptyState title={sessionsCopy.emptyLocalTitle} action={<>
    {!recordingNow && <Link className={styles.linkButton} to={routePath({ name: "live" })}>{sessionsCopy.goToLive}</Link>}
    {view.recorder?.rows.length ? <Button onClick={() => goToRecorderList(view)}>{sessionsCopy.addFromRecorder}</Button> : null}
    <Button variant="primary" onClick={view.importer.openDialog}>{sessionsCopy.importFiles}</Button>
  </>}>
    <p>{sessionsCopy.emptyLocalText}</p>
  </EmptyState>;
}

function LibraryState({ view }: { view: SessionsView }) {
  const { library, filters } = view;
  if (library.status === "loading" && !library.total) return <p className={styles.stateText} role="status">{sessionsCopy.loading}</p>;
  if (library.status === "error" && !library.total) {
    return <EmptyState status="error" title={library.error ?? sessionsCopy.readFailed}
      action={<Button onClick={library.retry}>{sessionsCopy.retry}</Button>} />;
  }
  if (library.empty) return <EmptyLibrary view={view} />;
  return filters.noMatchText ? <NoMatch filters={filters} /> : null;
}

export function SessionList({ view, openRequest, compact }: SessionListProps) {
  const headingId = useId();
  const { roving, onKeyDown } = useListFocus(view.rows);
  const showToolbar = view.library.total > 0;
  return <div className={styles.column}>
    {showToolbar && <Toolbar filters={view.filters} compact={compact} />}
    {view.mode === "local" && <RecordingNowRow />}
    {view.library.status === "error" && view.library.total > 0 && <Notice tone="error"
      actions={<Button onClick={view.library.retry}>{sessionsCopy.retry}</Button>}>{view.library.error}</Notice>}
    <LibraryState view={view} />
    {view.rows.length > 0 && <section aria-labelledby={headingId}>
      <VisuallyHidden as="div"><h2 id={headingId}>{sessionsCopy.listHeading}</h2></VisuallyHidden>
      <ul className={styles.list} onKeyDown={onKeyDown}>
        {view.rows.map((row, index) => <SessionRow key={row.id} row={row} index={index} roving={roving}
          onSelect={view.select} openRequest={openRequest} />)}
      </ul>
    </section>}
    {view.recorder && (view.recorder.rows.length > 0 || view.recorder.status === "error" || !view.library.empty)
      && <RecorderOnlyList recorder={view.recorder} />}
    <p className={styles.footer}>{sessionsCopy.footer}</p>
  </div>;
}
