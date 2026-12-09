import React, { useCallback, useEffect, useRef, useState } from "react";
import { desktopQuery, phoneQuery, useMediaQuery } from "../../../app/useMediaQuery";
import { Button, Drawer, Notice, uiCopy, useFileDrop } from "../../ui";
import { cx } from "../../ui/helpers";
import { ImportDialog } from "./ImportDialog";
import { SessionDetail } from "./SessionDetail";
import { SessionList, sessionTarget } from "./SessionList";
import type { OpenOrigin, OpenRequest } from "./SessionRow";
import { sessionsCopy } from "./sessionCopy";
import type { OpenView, SessionsFocus } from "./useSessionsView";
import { useSessionsView } from "./useSessionsView";
import styles from "./Explorer.module.scss";

type SessionsLayout = "split" | "sheet" | "page";

const focusWindowMs = 2000;

function focusWhenReady(element: HTMLElement | null): boolean {
  if (!element || !element.isConnected || element.closest("[inert]")) return false;
  element.focus();
  return true;
}

function useSessionsLayout(): SessionsLayout {
  const phone = useMediaQuery(phoneQuery);
  const desktop = useMediaQuery(desktopQuery);
  return phone ? "page" : desktop ? "split" : "sheet";
}

function useOpenRequest(open: OpenView): OpenRequest {
  const [origin, setOrigin] = useState<OpenOrigin>("detail");
  const { request: send } = open;
  const request = useCallback((id: string, from: OpenOrigin) => {
    setOrigin(from);
    send(id);
  }, [send]);
  return { pendingId: open.pendingId, origin, request, confirm: open.confirm, cancel: open.cancel };
}

function usePageFocus(layout: SessionsLayout, selectedId: string | undefined) {
  const previous = useRef(selectedId);
  useEffect(() => {
    const before = previous.current;
    previous.current = selectedId;
    if (layout !== "page" || before === selectedId) return undefined;
    const frame = requestAnimationFrame(() => {
      focusWhenReady(selectedId ? sessionTarget("detail") : before ? sessionTarget("row", before) : null);
    });
    return () => cancelAnimationFrame(frame);
  }, [layout, selectedId]);
}

function useFocusRequest(focus: SessionsFocus | undefined) {
  const done = useRef<number>();
  const seen = useRef<{ key: number; at: number }>();
  useEffect(() => {
    if (!focus || done.current === focus.key) return undefined;
    if (seen.current?.key !== focus.key) seen.current = { key: focus.key, at: Date.now() };
    if (Date.now() - seen.current.at > focusWindowMs) {
      done.current = focus.key;
      return undefined;
    }
    const frame = requestAnimationFrame(() => {
      const target = focus.target === "import" ? sessionTarget("import") : sessionTarget(focus.target, focus.id);
      if (focusWhenReady(target)) done.current = focus.key;
    });
    return () => cancelAnimationFrame(frame);
  });
}

function useExplorer() {
  const view = useSessionsView();
  const layout = useSessionsLayout();
  const drop = useFileDrop(view.importer.choose, !view.importer.busy);
  const openRequest = useOpenRequest(view.open);
  usePageFocus(layout, view.selectedId);
  useFocusRequest(view.focus);
  const split = layout === "split" && (view.detail !== undefined || view.library.total > 0);
  return { view, layout, drop, openRequest, split, pageDetail: layout === "page" && view.detail !== undefined };
}

export function Explorer() {
  const { view, layout, drop, openRequest, split, pageDetail } = useExplorer();
  const { detail } = view;
  const detailProps = { view, openRequest };
  return <div className={styles.view} data-over={drop.over || undefined} {...drop.handlers}>
    <div className={styles.header}>
      <h1 className={cx(styles.heading, pageDetail && styles.hiddenHeading)} data-route-heading tabIndex={-1}>{sessionsCopy.heading}</h1>
      {!pageDetail && <Button data-session-focus="import" onClick={view.importer.openDialog}>{sessionsCopy.importFiles}</Button>}
    </div>
    {view.notice && <Notice tone={view.notice.tone} className={styles.notice}
      actions={<Button variant="quiet" onClick={view.dismissNotice}>{uiCopy.close}</Button>}>{view.notice.text}</Notice>}
    <div className={styles.layout} data-layout={split ? "split" : undefined}>
      {!pageDetail && <SessionList view={view} openRequest={openRequest} compact={layout === "page"} />}
      {split && <div className={styles.detailColumn}>
        {detail ? <SessionDetail {...detailProps} detail={detail} frame="column" />
          : view.rows.length > 0 && <p className={styles.prompt}>{sessionsCopy.selectPrompt}</p>}
      </div>}
      {pageDetail && detail && <SessionDetail {...detailProps} detail={detail} frame="page" />}
    </div>
    {layout === "sheet" && <Drawer open={detail !== undefined} onClose={view.closeDetail} side="right"
      title={detail?.text?.title ?? sessionsCopy.heading}>
      {detail && <SessionDetail {...detailProps} detail={detail} frame="sheet" />}
    </Drawer>}
    <ImportDialog importer={view.importer} variant={layout === "page" ? "bottom" : "full"} />
  </div>;
}
