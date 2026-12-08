import React, { useId, useState } from "react";
import { Button, InlineConfirm, Notice, uiCopy, useEscapeLayer } from "../components/ui";
import { useConfirmFocus } from "../components/ui/useConfirmFocus";
import { replaceWarning } from "./openSlot";
import type { ReplaceWarning } from "./openSlot";
import { useOpenSession } from "./useOpenSession";
import styles from "./ReplaceConfirm.module.scss";

export type ReplaceIntent = "open-library" | "open-preview" | "open-comparison";

export interface ReplaceConfirmProps {
  intent: ReplaceIntent;
  onConfirm: () => void;
  onCancel: () => void;
}

export const replaceCopy = {
  saveFirst: "Save the comparison first?",
  saveComparison: "Save comparison",
  saving: "Saving...",
  discard: "Discard",
  waitForSave: "Wait for the save to finish.",
  openPreview: "Open live preview",
  replaces: (name: string) => `This replaces ${name} in Analyse. You can return to it.`,
} as const;

function useReplaceConfirm({ intent, onConfirm, onCancel }: ReplaceConfirmProps) {
  const { state, saveComparison, discardComparison } = useOpenSession();
  const [warning] = useState<ReplaceWarning>(() => replaceWarning(state, intent));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await saveComparison();
      onConfirm();
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : "The comparison could not be saved.");
    } finally {
      setSaving(false);
    }
  };
  const discard = () => {
    if (saving) return;
    discardComparison();
    onConfirm();
  };
  const cancel = () => { if (!saving) onCancel(); };
  return { warning, saving, error, save, discard, cancel };
}

function SaveFirst({ saving, error, onSave, onDiscard, onCancel }: {
  saving: boolean; error: string; onSave(): void; onDiscard(): void; onCancel(): void;
}) {
  const messageId = useId();
  const busyId = useId();
  const busyReason = saving ? busyId : undefined;
  const { cancelRef, returnFocus } = useConfirmFocus();
  const cancel = () => {
    if (saving) return;
    onCancel();
    returnFocus();
  };
  useEscapeLayer(true, cancel);
  return <div role="group" aria-labelledby={messageId} className={styles.confirm}>
    <p id={messageId} className={styles.message}>{replaceCopy.saveFirst}</p>
    {error && <Notice tone="error" live="alert">{error}</Notice>}
    <div className={styles.actions}>
      <Button variant="primary" busy={saving} busyLabel={replaceCopy.saving} onClick={onSave}>{replaceCopy.saveComparison}</Button>
      <Button variant="secondary" aria-disabled={saving || undefined} aria-describedby={busyReason} onClick={onDiscard}>
        {replaceCopy.discard}
      </Button>
      <Button ref={cancelRef} variant="secondary" aria-disabled={saving || undefined} aria-describedby={busyReason} onClick={cancel}>
        {uiCopy.cancel}
      </Button>
    </div>
    {saving && <p id={busyId} className={styles.reason}>{replaceCopy.waitForSave}</p>}
  </div>;
}

export function ReplaceConfirm(props: ReplaceConfirmProps): JSX.Element | null {
  const { warning, saving, error, save, discard, cancel } = useReplaceConfirm(props);
  if (warning.kind === "none") return null;
  if (warning.kind === "replace-open") {
    return <InlineConfirm message={replaceCopy.replaces(warning.name)} confirmLabel={replaceCopy.openPreview}
      onConfirm={props.onConfirm} onCancel={cancel} />;
  }
  return <SaveFirst saving={saving} error={error} onSave={() => { void save(); }} onDiscard={discard} onCancel={cancel} />;
}
