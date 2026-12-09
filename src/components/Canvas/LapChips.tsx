import React, { useId } from "react";
import { Button, Chip, ToggleButton } from "../ui";
import { lapChipText, lapTitle } from "../../analysis/lapLabels";
import type { SharedNames } from "../../analysis/lapLabels";
import { activeLapOption, lapListCopy } from "../../analysis/lapList";
import { lapState, referenceNotes } from "../../analysis/lapStates";
import type { LapStateContext } from "../../analysis/lapStates";
import { colourWarning } from "../../analysis/seriesColours";
import type { SeriesStyle } from "../../analysis/seriesColours";
import { analyseIds } from "../../analysis/useAnalyseView";
import { useChipFocus } from "../../analysis/useChipFocus";
import { usePlotBackground } from "../../analysis/usePlotBackground";
import type { Lap } from "../../types";
import styles from "./LapChips.module.scss";

export interface LapChipsProps {
  laps: readonly Lap[];
  names: SharedNames;
  styles: Record<string, SeriesStyle>;
  referenceId?: string;
  lapContext: LapStateContext;
  onRemove(lap: Lap): void;
}

function LapChip({ lap, names, style, reference, lapContext, onRemove }: { lap: Lap; names: SharedNames; style?: SeriesStyle; reference: boolean;
  lapContext: LapStateContext; onRemove(lap: Lap): void }) {
  const flags = lapState(lap, lapContext).flags;
  const text = lapChipText(lap, reference, names);
  return <Chip swatch={style?.colour} dash={style?.dash} onRemove={() => onRemove(lap)} removeLabel={lapListCopy.remove(text)}
    className={styles.chip}>
    <span className={styles.chipText} data-reference={reference || undefined}>{text}</span>
    {flags.length > 0 && <> <span className={styles.flags}>{flags.join(", ")}</span></>}
  </Chip>;
}

const lapsToggle = () => document.getElementById(analyseIds.lapsToggle);
const activeOption = () => document.querySelector<HTMLElement>(activeLapOption);

export function LapChipBar({ laps, names, styles: lapStyles, referenceId, lapContext, onRemove, onOpen, label }: LapChipsProps & {
  onOpen(): void; label?: string }) {
  const chips = useChipFocus(laps, onRemove, lapsToggle);
  return <div className={styles.bar}>
    <Button id={analyseIds.lapsToggle} variant="secondary" aria-haspopup={label ? undefined : "dialog"} onClick={onOpen}>
      {label ?? lapListCopy.open(laps.length)}</Button>
    <ul ref={chips.listRef} className={styles.scroller} aria-label={lapListCopy.selected(laps.length)}>
      {laps.map(lap => <li key={lap.lapId} data-lap-chip={lap.lapId}>
        <LapChip lap={lap} names={names} style={lapStyles[lap.lapId]} reference={lap.lapId === referenceId} lapContext={lapContext}
          onRemove={chips.remove} />
      </li>)}
    </ul>
  </div>;
}

function SelectedLap({ lap, names, style, reference, lapContext, onRemove, onReference, onColour }: {
  lap: Lap; names: SharedNames; style?: SeriesStyle; reference: boolean; lapContext: LapStateContext; onRemove(lap: Lap): void;
  onReference(lapId: string): void; onColour(lapId: string, colour: string): void }) {
  const colourId = useId();
  const background = usePlotBackground();
  const colour = style?.colour ?? "";
  const warning = background ? colourWarning(colour, background) : undefined;
  const notes = reference ? referenceNotes(lapState(lap, lapContext), lapContext.simulator) : [];
  return <li className={styles.selected} data-lap-chip={lap.lapId}>
    <LapChip lap={lap} names={names} style={style} reference={reference} lapContext={lapContext} onRemove={onRemove} />
    <div className={styles.controls}>
      <ToggleButton pressed={reference} onPressedChange={() => { if (!reference) onReference(lap.lapId); }}
        aria-label={reference ? `${lapTitle(lap, names)}: ${lapListCopy.isReference}` : `${lapListCopy.reference}: ${lapTitle(lap, names)}`}>
        {reference ? lapListCopy.isReference : lapListCopy.reference}
      </ToggleButton>
      <label className={styles.colour} htmlFor={colourId}>
        <span>{lapListCopy.colour}</span>
        <input id={colourId} type="color" value={colour} aria-label={`${lapListCopy.colour}: ${lapTitle(lap, names)}`}
          onChange={event => onColour(lap.lapId, event.currentTarget.value)} />
      </label>
    </div>
    {warning && <p className={styles.warning}>{warning}</p>}
    {notes.map(note => <p key={note} className={styles.note}>{note}</p>)}
  </li>;
}

export function SelectedLaps({ laps, names, styles: lapStyles, referenceId, lapContext, onRemove, onReference, onColour }: LapChipsProps & {
  onReference(lapId: string): void; onColour(lapId: string, colour: string): void }) {
  const headingId = useId();
  const chips = useChipFocus(laps, onRemove, activeOption);
  if (!laps.length) return null;
  return <section className={styles.section} aria-labelledby={headingId}>
    <h3 id={headingId} className={styles.heading}>{lapListCopy.selected(laps.length)}</h3>
    <ul ref={chips.listRef} className={styles.selectedList}>
      {laps.map(lap => <SelectedLap key={lap.lapId} lap={lap} names={names} style={lapStyles[lap.lapId]} reference={lap.lapId === referenceId}
        lapContext={lapContext} onRemove={chips.remove} onReference={onReference} onColour={onColour} />)}
    </ul>
  </section>;
}
