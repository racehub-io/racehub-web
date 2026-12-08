import React, { useCallback, useId } from "react";
import { Button, SearchField, Select, ToggleButton, VisuallyHidden } from "../../ui";
import { lapLabelCopy } from "../../../analysis/lapLabels";
import type { SharedNames } from "../../../analysis/lapLabels";
import { lapCountText, lapListCopy } from "../../../analysis/lapList";
import type { LapOrder } from "../../../analysis/lapList";
import { lapStateCopy } from "../../../analysis/lapStates";
import type { LapStateContext } from "../../../analysis/lapStates";
import type { SeriesStyle } from "../../../analysis/seriesColours";
import { analyseIds } from "../../../analysis/useAnalyseView";
import { driverRowHeight, lapRowHeight, useLapList } from "../../../analysis/useLapList";
import type { Lap } from "../../../types";
import { SelectedLaps } from "../LapChips";
import { LapSelector } from "./LapSelector";
import styles from "./SessionPanel.module.scss";

export interface SessionPanelProps {
  laps: readonly Lap[];
  names: SharedNames;
  sessionId?: string;
  selected: Record<string, Lap>;
  selectedLaps: readonly Lap[];
  referenceId?: string;
  styles: Record<string, SeriesStyle>;
  lapContext: LapStateContext;
  onToggle(lap: Lap): void;
  onReference(lapId: string): void;
  onColour(lapId: string, colour: string): void;
  onHide?(): void;
  showHeading: boolean;
}

const orderOptions: Array<{ value: LapOrder; label: string }> = [
  { value: "recording", label: lapListCopy.recordingOrder },
  { value: "time", label: lapListCopy.timeOrder },
];

function LapFilters({ list }: { list: ReturnType<typeof useLapList> }) {
  return <div className={styles.filters}>
    <SearchField label={lapListCopy.search} value={list.filter.query} data-shortcut-search=""
      onChange={event => list.update({ query: event.currentTarget.value })} />
    <div className={styles.selects}>
      {list.drivers.length > 1 && <Select label={lapListCopy.driver} value={list.filter.driver}
        options={[{ value: "", label: lapListCopy.allDrivers }, ...list.drivers]}
        onChange={event => list.update({ driver: event.currentTarget.value })} />}
      <Select label={lapListCopy.order} value={list.filter.order} options={orderOptions}
        onChange={event => list.setOrder(event.currentTarget.value === "time" ? "time" : "recording")} />
    </div>
    <ToggleButton pressed={list.filter.completeValidOnly} disabledReason={list.completeAvailable ? undefined : lapListCopy.noComplete}
      onPressedChange={pressed => list.update({ completeValidOnly: pressed })}>{lapListCopy.completeOnly}</ToggleButton>
  </div>;
}

function LapRows({ props, list, hintId }: { props: SessionPanelProps; list: ReturnType<typeof useLapList>; hintId: string }) {
  const empty = !props.laps.length ? lapListCopy.none : !list.items.length ? lapListCopy.noMatch : undefined;
  return <div ref={list.scrollRef} className={styles.scroll} onScroll={list.onScroll}>
    {empty ? <p className={styles.empty}>{empty}</p> : <div role="listbox" aria-multiselectable="true" aria-label={lapListCopy.listLabel} aria-describedby={hintId}
      className={styles.listbox} style={{ height: list.total }}>
      {list.rendered.map(index => {
        const item = list.items[index];
        const top = list.offsets[index];
        if (item.kind === "driver") {
          return <div key={item.key} aria-hidden="true" className={styles.driver} style={{ top, height: driverRowHeight }}>
            <span>{item.label}</span><span className={styles.driverCount}>{item.count}</span>
          </div>;
        }
        const lap = item.lap;
        const selected = Boolean(props.selected[lap.lapId]);
        return <LapSelector key={item.key} lap={lap} names={props.names} top={top} height={lapRowHeight} selected={selected}
          reference={selected && lap.lapId === props.referenceId} active={index === list.activeIndex} state={list.stateOf(lap)}
          style={props.styles[lap.lapId]} position={list.position(index)} setSize={list.lapCount} optionRef={list.optionRef(index)}
          onToggle={() => { list.setActive(index); props.onToggle(lap); }} onKeyDown={event => list.onKeyDown(event, index, lap)}
          onFocus={() => list.setActive(index)} />;
      })}
    </div>}
  </div>;
}

export function SessionPanel(props: SessionPanelProps) {
  const headingId = useId();
  const hintId = useId();
  const isSelected = useCallback((lapId: string) => Boolean(props.selected[lapId]), [props.selected]);
  const list = useLapList({ laps: props.laps, names: props.names, lapContext: props.lapContext, sessionId: props.sessionId, onToggle: props.onToggle,
    onReference: props.onReference, isSelected });
  const parquet = props.lapContext.format === "parquet";
  return <section className={styles.sessionPanel} aria-labelledby={props.showHeading ? headingId : undefined} aria-label={props.showHeading ? undefined : lapListCopy.title}
    data-laps-panel="">
    {props.showHeading && <div className={styles.header}>
      <h2 id={headingId} className={styles.title}>{lapListCopy.title}</h2>
      {props.onHide && <Button id={analyseIds.lapsHide} variant="quiet" onClick={props.onHide}>{lapListCopy.hide}</Button>}
    </div>}
    <SelectedLaps laps={props.selectedLaps} names={props.names} styles={props.styles} referenceId={props.referenceId} lapContext={props.lapContext}
      onRemove={props.onToggle} onReference={props.onReference} onColour={props.onColour} />
    <LapFilters list={list} />
    <p className={styles.count}>{lapCountText(list.lapCount, props.laps.length, props.selectedLaps.length)}</p>
    {parquet && <p className={styles.note}>{lapLabelCopy.parquetNames} {lapStateCopy.pitNotEvaluatedParquet}</p>}
    {!parquet && props.lapContext.pitStatusReported === false && <p className={styles.note}>{lapStateCopy.pitNotReported}</p>}
    <VisuallyHidden id={hintId}>{lapListCopy.keys}</VisuallyHidden>
    <LapRows props={props} list={list} hintId={hintId} />
  </section>;
}
