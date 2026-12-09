import React, { useRef } from "react";
import { Button, InlineConfirm } from "../../ui";
import { sessionsCopy } from "./sessionCopy";
import type { RemoveView } from "./useSessionsView";
import styles from "./SessionDetail.module.scss";

export function RemoveConfirm({ id, remove, note }: { id: string; remove: RemoveView; note: string }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  return <div className={styles.remove}>
    {remove.id === id && remove.message
      ? <InlineConfirm message={remove.message} confirmLabel={sessionsCopy.remove} tone="danger" busy={remove.busy}
        error={remove.error} onConfirm={remove.confirm} onCancel={remove.cancel} returnFocusRef={triggerRef} />
      : <Button ref={triggerRef} onClick={() => remove.start(id)}>{sessionsCopy.remove}</Button>}
    <p className={styles.note}>{note}</p>
  </div>;
}
