import React, { useEffect, useRef, useState } from "react";
import { Button, Menu, Notice, uiCopy } from "../components/ui";
import type { MenuItem } from "../components/ui";
import { readerErrorText } from "../library/importChecks";
import { runDocumentExport, runExport } from "../library/exportService";
import type { ExportOptionId } from "../library/exportService";
import { useLibraryCatalogue } from "../library/useLibraryCatalogue";
import { browserOnly } from "../runtime";
import { exportMenuModel, popupSide } from "./exportMenuModel";
import type { PopupSide } from "./exportMenuModel";
import { useOpenSession } from "./useOpenSession";
import styles from "./ExportMenu.module.scss";

export interface ExportMenuProps { entryId: string; align?: PopupSide }

const exportCopy = {
  label: "Export",
  busy: "An export is running.",
  cancelled: "Operation cancelled. The source file is unchanged.",
  failed: "The export failed.",
} as const;

function isDocumentExport(id: ExportOptionId): id is "normalized-json" | "normalized-csv" {
  return id === "normalized-json" || id === "normalized-csv";
}

function usePopupSide(fixed: PopupSide | undefined) {
  const [measured, setMeasured] = useState<PopupSide>("start");
  const measure = (event: { currentTarget: HTMLElement }) => {
    const next = popupSide(event.currentTarget.getBoundingClientRect(), document.documentElement.clientWidth);
    if (next !== measured) setMeasured(next);
  };
  return { side: fixed ?? measured, measure };
}

function useExportMenu(entryId: string) {
  const { state, selectedLapIds } = useOpenSession();
  const { entries, status, error: libraryError } = useLibraryCatalogue();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const running = useRef<AbortController>();
  const model = exportMenuModel({ entryId, state, entries, status, error: libraryError, selectedLapCount: selectedLapIds.length, pagesBuild: browserOnly });
  useEffect(() => () => running.current?.abort(), []);

  const run = async (id: ExportOptionId) => {
    const controller = new AbortController();
    running.current = controller;
    setBusy(true);
    setError("");
    setNotice("");
    setProgress(uiCopy.working);
    try {
      if (model.comparison && isDocumentExport(id)) await runDocumentExport(id, model.comparison);
      else await runExport(id, entryId, selectedLapIds, { signal: controller.signal, onProgress: setProgress });
    } catch (failure) {
      if (controller.signal.aborted) setNotice(exportCopy.cancelled);
      else setError(readerErrorText(failure instanceof Error && failure.message ? failure.message : exportCopy.failed));
    } finally {
      if (running.current === controller) running.current = undefined;
      setBusy(false);
      setProgress("");
    }
  };

  const items: MenuItem[] = model.options.map(option => ({
    id: option.id, label: option.label, description: option.description || undefined,
    disabledReason: busy ? exportCopy.busy : option.reason, onSelect: () => { void run(option.id); },
  }));
  return { items, note: model.note, unavailable: model.unavailable, busy, status: busy ? progress : notice, error,
    cancel: () => running.current?.abort() };
}

export function ExportMenu({ entryId, align }: ExportMenuProps): JSX.Element {
  const view = useExportMenu(entryId);
  const { side, measure } = usePopupSide(align);
  return <div className={styles.exportMenu} data-align={side} onPointerDownCapture={measure} onKeyDownCapture={measure}>
    <Menu label={exportCopy.label} items={view.items} note={view.note} triggerDisabledReason={view.unavailable} align={side} />
    <div className={styles.status}>
      <p role="status" className={styles.statusText}>{view.status}</p>
      {view.busy && <Button variant="quiet" onClick={view.cancel}>{uiCopy.cancel}</Button>}
    </div>
    {view.error && <Notice tone="error" live="alert" className={styles.error}>{view.error}</Notice>}
  </div>;
}
