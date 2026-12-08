import React, { FormEvent, useEffect, useState } from "react";
import { Chip, Field, Popover } from "../ui";
import type { AnalysisAxis } from "./LineChartPanel/analysis";
import { rangeUnavailableText } from "../../analysis/analyseModel";
import { axisDetails } from "../../analysis/channelInfo";
import { plotCopy } from "../../analysis/plotCopy";
import { rangeChipText, rangeFromInputs } from "../../analysis/rangeClamp";
import type { Extent } from "../../analysis/rangeClamp";
import type { XRange } from "../../analysis/types";
import styles from "./AnalyseToolbar.module.scss";

export interface RangeChipProps {
  range?: XRange;
  axis: AnalysisAxis;
  extent?: Extent;
  inline?: boolean;
  lapCount: number;
  reading?: boolean;
  reasonId?: string;
  onRange(range: XRange | undefined): void;
  onMessage(text: string): void;
}

export const rangeChipCopy = {
  set: "Set",
  title: "Set the range",
  from: (unit: string) => `From (${unit})`,
  to: (unit: string) => `To (${unit})`,
  hint: "Leave a field empty to use the lap end. Enter applies.",
  clear: "Clear range",
} as const;

function inputText(value: number | undefined, digits: number): string {
  return value === undefined || !Number.isFinite(value) ? "" : value.toFixed(digits);
}

function useRangeForm({ range, axis, extent, onRange, onMessage }: RangeChipProps) {
  const digits = axisDetails(axis).digits;
  const [from, setFrom] = useState(() => inputText(range?.x0, digits));
  const [to, setTo] = useState(() => inputText(range?.x1, digits));
  const [error, setError] = useState("");
  useEffect(() => {
    setFrom(inputText(range?.x0, digits));
    setTo(inputText(range?.x1, digits));
    setError("");
  }, [range?.x0, range?.x1, digits]);
  const apply = (): boolean => {
    if (!extent) return false;
    const result = rangeFromInputs(from, to, extent);
    if (!result.range) { setError(result.error ?? ""); return false; }
    setError("");
    if (result.range.x0 !== range?.x0 || result.range.x1 !== range?.x1) {
      onRange(result.range);
      onMessage(plotCopy.rangeSet(result.range, axis));
    }
    return true;
  };
  return { from, to, setFrom, setTo, error, apply, unit: axisDetails(axis).unit };
}

function RangeForm({ props, onApplied }: { props: RangeChipProps; onApplied?(): void }) {
  const form = useRangeForm(props);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (form.apply()) onApplied?.();
  };
  return <form className={styles.rangeForm} onSubmit={submit} noValidate>
    <Field label={rangeChipCopy.from(form.unit)} inputMode="decimal" value={form.from}
      onChange={event => form.setFrom(event.currentTarget.value)} onBlur={() => form.apply()} />
    <Field label={rangeChipCopy.to(form.unit)} inputMode="decimal" value={form.to} error={form.error || undefined}
      onChange={event => form.setTo(event.currentTarget.value)} onBlur={() => form.apply()} />
    <p className={styles.hint}>{rangeChipCopy.hint}</p>
    <button type="submit" hidden />
  </form>;
}

export function RangeChip(props: RangeChipProps) {
  const { range, axis, extent, inline, lapCount, reading, onRange, onMessage } = props;
  const unavailable = rangeUnavailableText(extent, lapCount, axis, reading);
  const chip = range
    ? <Chip onRemove={() => { onRange(undefined); onMessage(plotCopy.rangeCleared); }} removeLabel={rangeChipCopy.clear}>{rangeChipText(range, axis)}</Chip>
    : <Chip>{rangeChipText(range, axis)}</Chip>;
  return <div className={styles.range} data-inline={inline || undefined}>
    {chip}
    {inline
      ? (unavailable ? <p className={styles.hint}>{unavailable}</p> : <RangeForm props={props} />)
      : <Popover label={rangeChipCopy.set} title={rangeChipCopy.title} triggerVariant="secondary" triggerDisabledReason={unavailable}
        triggerDescribedBy={props.reasonId}>
        {close => <RangeForm props={props} onApplied={close} />}
      </Popover>}
  </div>;
}
