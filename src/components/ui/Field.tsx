import React, { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, forwardRef, useId } from "react";
import { StatusGlyph } from "./StatusBadge";
import { cx, joinIds, selectedLabel } from "./helpers";
import styles from "./Field.module.scss";

interface FieldFrameProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  unavailableReason?: string;
  className?: string;
}

interface FieldIds {
  control: string;
  hint: string;
  error: string;
  reason: string;
}

function useFieldIds(id: string | undefined): FieldIds {
  const base = useId();
  const control = id ?? `${base}-control`;
  return { control, hint: `${base}-hint`, error: `${base}-error`, reason: `${base}-reason` };
}

function describedBy(ids: FieldIds, frame: FieldFrameProps, own: string | undefined): string | undefined {
  return joinIds(own, frame.hint !== undefined && ids.hint, frame.unavailableReason && ids.reason, frame.error && ids.error);
}

function FieldFrame({ ids, frame, children }: { ids: FieldIds; frame: FieldFrameProps; children: ReactNode }) {
  return <div className={cx(styles.field, frame.className)} data-invalid={frame.error ? "true" : undefined}
    data-unavailable={frame.unavailableReason ? "true" : undefined}>
    <label htmlFor={ids.control} className={styles.label}>{frame.label}</label>
    {frame.hint !== undefined && <span id={ids.hint} className={styles.hint}>{frame.hint}</span>}
    {children}
    {frame.unavailableReason && <span id={ids.reason} className={styles.reason}>{frame.unavailableReason}</span>}
    {frame.error && <span id={ids.error} className={styles.error}><StatusGlyph tone="failed" />{frame.error}</span>}
  </div>;
}

export interface FieldProps extends FieldFrameProps, Omit<InputHTMLAttributes<HTMLInputElement>, "disabled" | "className"> {}

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, hint, error, unavailableReason, className, id, readOnly, ...rest }, ref) {
  const frame = { label, hint, error, unavailableReason, className };
  const ids = useFieldIds(id);
  return <FieldFrame ids={ids} frame={frame}>
    <input ref={ref} {...rest} id={ids.control} className={styles.control}
      readOnly={readOnly || Boolean(unavailableReason)}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(ids, frame, rest["aria-describedby"])} />
  </FieldFrame>;
});

export type SearchFieldProps = Omit<FieldProps, "type">;

export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(props, ref) {
  return <Field ref={ref} autoComplete="off" spellCheck={false} enterKeyHint="search" {...props} type="search"
    className={cx(styles.search, props.className)} />;
});

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends FieldFrameProps, Omit<SelectHTMLAttributes<HTMLSelectElement>, "disabled" | "className" | "children" | "value"> {
  options: ReadonlyArray<SelectOption>;
  value: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, unavailableReason, className, id, options, value, ...rest }, ref) {
  const frame = { label, hint, error, unavailableReason, className };
  const ids = useFieldIds(id);
  const describedById = describedBy(ids, frame, rest["aria-describedby"]);
  return <FieldFrame ids={ids} frame={frame}>
    {unavailableReason
      ? <input id={ids.control} className={styles.control} readOnly value={selectedLabel(options, value)}
        aria-describedby={describedById} />
      : <span className={styles.selectWrap}>
        <select ref={ref} {...rest} id={ids.control} value={value} className={cx(styles.control, styles.select)}
          aria-invalid={error ? true : undefined} aria-describedby={describedById}>
          {options.map(option => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
        </select>
      </span>}
  </FieldFrame>;
});
