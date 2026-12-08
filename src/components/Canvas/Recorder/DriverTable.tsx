import React, { KeyboardEvent, useRef, useState } from "react";
import { VisuallyHidden } from "../../ui";
import { drivingChannels, monitorCopy, rovingTarget } from "./monitorView";
import type { ColumnView, DriverRowView, RowAge } from "./monitorView";
import { liveViewCopy } from "./useLiveView";
import { ValueCell } from "./ValueCell";
import styles from "./DriverTable.module.scss";

const pageSize = 10;
const scrollStep = 120;

export interface RovingItemProps {
  ref(element: HTMLElement | null): void;
  tabIndex: number;
  onFocus(): void;
  onClick(): void;
  onKeyDown(event: KeyboardEvent<HTMLElement>): void;
}

function activeId(focusId: string | undefined, selectedId: string | undefined, ids: readonly string[]): string | undefined {
  if (focusId !== undefined && ids.includes(focusId)) return focusId;
  if (selectedId !== undefined && ids.includes(selectedId)) return selectedId;
  return ids[0];
}

export function useDriverRoving(ids: readonly string[], selectedId: string | undefined, select: (id: string) => void) {
  const [focusId, setFocusId] = useState<string>();
  const elements = useRef(new Map<string, HTMLElement>());
  const active = activeId(focusId, selectedId, ids);
  const moveTo = (id: string) => {
    setFocusId(id);
    elements.current.get(id)?.focus();
  };
  return (id: string, index: number): RovingItemProps => ({
    ref: element => {
      if (element) elements.current.set(id, element);
      else elements.current.delete(id);
    },
    tabIndex: id === active ? 0 : -1,
    onFocus: () => setFocusId(id),
    onClick: () => {
      setFocusId(id);
      select(id);
    },
    onKeyDown: event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        select(id);
        return;
      }
      const target = rovingTarget(event.key, index, ids.length, pageSize);
      if (target === undefined) return;
      event.preventDefault();
      moveTo(ids[target]);
    },
  });
}

export function DriverName({ row }: { row: DriverRowView }) {
  return <span className={styles.name}>
    <span className={styles.label} data-kind={row.labelKind} title={row.labelKind === "id" ? row.id : undefined}>{row.label}</span>
    {row.you && <span className={styles.you}>
      <span aria-hidden="true">{monitorCopy.you}</span>
      <VisuallyHidden>{monitorCopy.youSpoken}</VisuallyHidden>
    </span>}
  </span>;
}

export function AgeText({ age }: { age: RowAge }) {
  return <>
    {age.text}
    {age.state === "retained" && <> <span className={styles.old}>{monitorCopy.old}</span></>}
  </>;
}

function isDriving(column: ColumnView): boolean {
  return column.channel !== undefined && drivingChannels.includes(column.channel);
}

function Cell({ column, row }: { column: ColumnView; row: DriverRowView }) {
  if (column.id === "driver") return <th scope="row" data-col="driver"><DriverName row={row} /></th>;
  if (column.id === "age") {
    return <td data-col="age" data-kind={row.age.kind} data-state={row.age.state}><AgeText age={row.age} /></td>;
  }
  const view = column.channel ? row.values[column.channel] : undefined;
  return <td data-col={column.id}>
    {view && <ValueCell view={view} variant="table" className={column.id === "position" ? styles.position : undefined} />}
  </td>;
}

function RowCells({ row, columns }: { row: DriverRowView; columns: readonly ColumnView[] }) {
  const driving = columns.filter(isDriving);
  const first = driving[0];
  return <>
    {columns.map(column => {
      if (!row.drivingNote || !isDriving(column)) return <Cell key={column.id} column={column} row={row} />;
      if (column !== first) return null;
      return <td key="driving" colSpan={driving.length} data-col="driving">{row.drivingNote}</td>;
    })}
  </>;
}

function scrollSideways(event: KeyboardEvent<HTMLElement>, area: HTMLDivElement | null): boolean {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return false;
  event.preventDefault();
  area?.scrollBy({ left: event.key === "ArrowLeft" ? -scrollStep : scrollStep });
  return true;
}

export interface DriverTableProps {
  rows: readonly DriverRowView[];
  columns: readonly ColumnView[];
  selectedId?: string;
  select(id: string): void;
  caption?: string;
  full?: boolean;
}

export function DriverTable({ rows, columns, selectedId, select, caption, full = false }: DriverTableProps) {
  const areaRef = useRef<HTMLDivElement>(null);
  const item = useDriverRoving(rows.map(row => row.id), selectedId, select);
  const hasPosition = columns.some(column => column.id === "position");
  return <div ref={areaRef} className={styles.area} role="region" aria-label={liveViewCopy.driversTable} data-full={full || undefined}>
    <table className={styles.table} role="grid" aria-label={liveViewCopy.drivers} data-position={hasPosition} data-full={full || undefined}>
      {caption && <caption className={styles.caption}>{caption}</caption>}
      <thead>
        <tr>
          {columns.map(column => <th key={column.id} scope="col" data-col={column.id}>
            <span className={styles.header}>{column.header}</span>{column.unit && <> <span className={styles.unit}>({column.unit})</span></>}
          </th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const { onKeyDown, ...props } = item(row.id, index);
          return <tr key={row.id} {...props} aria-selected={row.id === selectedId} data-you={row.you || undefined}
            onKeyDown={event => { if (!scrollSideways(event, areaRef.current)) onKeyDown(event); }}>
            <RowCells row={row} columns={columns} />
          </tr>;
        })}
      </tbody>
    </table>
  </div>;
}
