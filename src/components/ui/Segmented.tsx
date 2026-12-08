import React, { MouseEvent, ReactNode, useId } from "react";
import { cx, isPlainClick, joinIds } from "./helpers";
import { useRovingIndex } from "./useRovingIndex";
import styles from "./Segmented.module.scss";

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  disabledReason?: string;
  href?: string;
}

export interface SegmentedProps<T extends string> {
  label: string;
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T | undefined;
  onChange(value: T): void;
  semantics?: "radio" | "current";
  variant?: "nav" | "axis" | "sort";
  className?: string;
}

function useSegmented<T extends string>({ options, value, onChange, semantics = "radio" }: SegmentedProps<T>) {
  const baseId = useId();
  const selectedIndex = options.findIndex(option => option.value === value);
  const roving = useRovingIndex(options.length, Math.max(0, selectedIndex));
  const choose = (option: SegmentedOption<T>) => {
    if (!option.disabledReason && option.value !== value) onChange(option.value);
  };
  const onClick = (option: SegmentedOption<T>, index: number) => (event: MouseEvent<HTMLElement>) => {
    roving.setFocusIndex(index);
    if (option.disabledReason) {
      event.preventDefault();
      return;
    }
    if (option.href && !isPlainClick(event)) return;
    event.preventDefault();
    choose(option);
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (semantics !== "radio") return;
    const next = roving.onKeyDown(event);
    if (next !== undefined) choose(options[next]);
  };
  const tabIndex = (index: number) => {
    if (semantics !== "radio") return undefined;
    const active = selectedIndex >= 0 ? selectedIndex : roving.focusIndex;
    return index === active ? 0 : -1;
  };
  const reasonId = (index: number) => `${baseId}-reason-${index}`;
  return { selectedIndex, roving, onClick, onKeyDown, tabIndex, reasonId };
}

export function Segmented<T extends string>(props: SegmentedProps<T>) {
  const { label, options, semantics = "radio", variant = "axis", className } = props;
  const { selectedIndex, roving, onClick, onKeyDown, tabIndex, reasonId } = useSegmented(props);
  const radio = semantics === "radio";
  const items = options.map((option, index) => {
    const selected = index === selectedIndex;
    const common = {
      ref: roving.itemRef(index),
      className: styles.item,
      tabIndex: tabIndex(index),
      "aria-disabled": option.disabledReason ? true : undefined,
      "aria-describedby": joinIds(option.disabledReason && reasonId(index)),
      onClick: onClick(option, index),
    };
    if (radio) {
      return <button key={option.value} type="button" role="radio" aria-checked={selected} {...common}>{option.label}</button>;
    }
    const current = selected ? (variant === "nav" ? "page" : "true") : undefined;
    return option.href
      ? <a key={option.value} href={option.href} aria-current={current} {...common}>{option.label}</a>
      : <button key={option.value} type="button" aria-current={current} {...common}>{option.label}</button>;
  });
  const reasons = options.map((option, index) => option.disabledReason
    && <span key={option.value} id={reasonId(index)} className={styles.reason}>{option.label}: {option.disabledReason}</span>);
  const group = radio
    ? <div role="radiogroup" aria-label={label} className={styles.group} data-variant={variant} onKeyDown={onKeyDown}>{items}</div>
    : variant === "nav"
      ? <nav aria-label={label} className={styles.group} data-variant={variant}>{items}</nav>
      : <div role="group" aria-label={label} className={styles.group} data-variant={variant}>{items}</div>;
  return <div className={cx(styles.segmented, className)}>
    {group}
    {reasons.some(Boolean) && <div className={styles.reasons}>{reasons}</div>}
  </div>;
}
