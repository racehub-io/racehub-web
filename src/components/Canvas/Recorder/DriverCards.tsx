import React from "react";
import { AgeText, DriverName, useDriverRoving } from "./DriverTable";
import type { DriverRowView } from "./monitorView";
import type { MonitorChannel } from "./monitor";
import { liveViewCopy } from "./useLiveView";
import { ValueCell } from "./ValueCell";
import styles from "./DriverCards.module.scss";

const cardChannels: readonly MonitorChannel[] = ["speed", "throttle", "brake", "gear"];

function present(row: DriverRowView, channel: MonitorChannel): boolean {
  const state = row.values[channel].state;
  return state === "current" || state === "retained";
}

function CardValues({ row }: { row: DriverRowView }) {
  if (row.drivingNote) return <span className={styles.note}>{row.drivingNote}</span>;
  return <>{cardChannels.map(channel => <ValueCell key={channel} view={row.values[channel]} variant="card" />)}</>;
}

export interface DriverCardsProps {
  rows: readonly DriverRowView[];
  selectedId?: string;
  select(id: string): void;
  caption?: string;
}

export function DriverCards({ rows, selectedId, select, caption }: DriverCardsProps) {
  const item = useDriverRoving(rows.map(row => row.id), selectedId, select);
  return <div className={styles.cards}>
    {caption && <p className={styles.caption}>{caption}</p>}
    <ul className={styles.list} role="listbox" aria-label={liveViewCopy.drivers}>
      {rows.map((row, index) => <li key={row.id} {...item(row.id, index)} role="option" aria-selected={row.id === selectedId}
        className={styles.card} data-you={row.you || undefined}>
        <span className={styles.first}>
          {row.position !== undefined && <ValueCell view={row.values.car_position} variant="card" className={styles.position} />}
          <span className={styles.driver}><DriverName row={row} /></span>
          {present(row, "lap_number") && <span className={styles.lap}>
            <span aria-hidden="true">{row.values.lap_number.label} </span><ValueCell view={row.values.lap_number} variant="card" />
          </span>}
          <span className={styles.age} data-kind={row.age.kind} data-state={row.age.state}><AgeText age={row.age} /></span>
        </span>
        <span className={styles.second}><CardValues row={row} /></span>
      </li>)}
    </ul>
  </div>;
}
