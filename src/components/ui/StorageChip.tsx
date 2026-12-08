import React from "react";
import { storageChipText } from "./copy";
import { cx } from "./helpers";
import styles from "./StorageChip.module.scss";

export type StorageChipKind = keyof typeof storageChipText;

export interface StorageChipProps {
  kind: StorageChipKind;
  className?: string;
}

export function StorageChip({ kind, className }: StorageChipProps) {
  return <span className={cx(styles.chip, className)} data-kind={kind}>
    <svg className={styles.icon} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {kind === "recorder-reference"
        ? <><ellipse cx="8" cy="4" rx="5" ry="2" /><path d="M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4" /></>
        : <><rect x="2.5" y="4.5" width="9" height="9" rx="1" /><path d="M5 2.5h7.5a1 1 0 0 1 1 1V11" /></>}
    </svg>
    <span>{storageChipText[kind]}</span>
  </span>;
}
