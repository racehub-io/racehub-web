import React, { FormEvent, useEffect, useRef } from "react";
import { Button, Field, uiCopy, useEscapeLayer } from "../../ui";
import { sessionsCopy } from "./sessionCopy";
import type { RenameView } from "./useSessionsView";
import styles from "./SessionDetail.module.scss";

function useRenameForm(rename: RenameView) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  useEscapeLayer(true, rename.cancel);
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    rename.save();
  };
  return { inputRef, onSubmit };
}

export function RenameForm({ rename }: { rename: RenameView }) {
  const { inputRef, onSubmit } = useRenameForm(rename);
  return <form className={styles.rename} onSubmit={onSubmit}>
    <Field ref={inputRef} label={sessionsCopy.renameLabel} value={rename.value} maxLength={rename.maxLength} error={rename.error}
      autoComplete="off" spellCheck={false} onChange={event => rename.setValue(event.currentTarget.value)} className={styles.renameField} />
    <div className={styles.actions}>
      <Button type="submit" variant="primary" busy={rename.busy} busyLabel={sessionsCopy.saving}>{sessionsCopy.saveName}</Button>
      <Button disabledReason={rename.busy ? uiCopy.busyReason : undefined} onClick={rename.cancel}>{uiCopy.cancel}</Button>
    </div>
  </form>;
}
