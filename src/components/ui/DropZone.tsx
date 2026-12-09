import React, { ChangeEvent, ReactNode, useRef } from "react";
import { Button } from "./Button";
import type { ButtonVariant } from "./Button";
import { Notice } from "./Notice";
import { uiCopy } from "./copy";
import { cx } from "./helpers";
import { useFileDrop } from "./useFileDrop";
import styles from "./DropZone.module.scss";

export interface DropZoneProps {
  onFiles(files: File[]): void;
  accept?: string;
  multiple?: boolean;
  unavailableReason?: string;
  busyPrompt?: string;
  progress?: ReactNode;
  error?: ReactNode;
  children?: ReactNode;
  chooseLabel?: string;
  chooseVariant?: ButtonVariant;
  className?: string;
}

function useDropZone(onFiles: (files: File[]) => void, enabled: boolean) {
  const inputRef = useRef<HTMLInputElement>(null);
  const drop = useFileDrop(onFiles, enabled);
  const choose = () => inputRef.current?.click();
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (enabled && files.length) onFiles(files);
  };
  return { inputRef, drop, choose, onChange };
}

export function DropZone({ onFiles, accept, multiple = true, unavailableReason, busyPrompt, progress, error, children,
  chooseLabel = uiCopy.chooseFiles, chooseVariant = "secondary", className }: DropZoneProps) {
  const { inputRef, drop, choose, onChange } = useDropZone(onFiles, !unavailableReason);
  return <div className={cx(styles.zone, className)} data-over={drop.over || undefined}
    data-unavailable={unavailableReason ? "true" : undefined} {...drop.handlers}>
    <p className={styles.prompt}>
      <span className={unavailableReason ? undefined : styles.dropPrompt}>{unavailableReason ? (busyPrompt ?? uiCopy.importUnavailable) : uiCopy.dropPrompt}</span>
      <Button variant={chooseVariant} disabledReason={unavailableReason} onClick={choose}>{chooseLabel}</Button>
    </p>
    <input ref={inputRef} type="file" className={styles.input} accept={accept} multiple={multiple}
      tabIndex={-1} aria-hidden="true" onChange={onChange} />
    {children !== undefined && <div className={styles.details}>{children}</div>}
    {progress !== undefined && <div className={styles.progress}>{progress}</div>}
    {error !== undefined && <Notice tone="error" live="alert">{error}</Notice>}
  </div>;
}
