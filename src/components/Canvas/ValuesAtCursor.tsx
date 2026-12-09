import React, { useMemo } from "react";
import { Disclosure, uiCopy } from "../ui";
import type { AnalysisAxis } from "./LineChartPanel/analysis";
import type { Domain } from "../../analysis/axisTicks";
import { axisValueText } from "../../analysis/channelInfo";
import type { ChannelInfo } from "../../analysis/channelInfo";
import { useCursorX } from "../../analysis/cursorStore";
import { readoutCopy, referenceFirst, sampleAt, sampleText } from "../../analysis/cursorReadout";
import { deltaCopy } from "../../analysis/deltaEligibility";
import { lapChipText } from "../../analysis/lapLabels";
import type { SharedNames } from "../../analysis/lapLabels";
import type { LapSeries, SeriesCache } from "../../analysis/seriesCache";
import type { Lap } from "../../types";
import styles from "./Canvas.module.scss";

export interface ValueColumn {
  key: string;
  title: string;
  info: ChannelInfo;
  load(): LapSeries[];
}

export interface ValuesAtCursorProps {
  laps: readonly Lap[];
  names: SharedNames;
  columns: ValueColumn[];
  referenceId?: string;
  axis: AnalysisAxis;
  domain?: Domain;
}

export function deltaColumn(series: SeriesCache, referenceId: string | undefined): ValueColumn {
  return { key: "delta", title: deltaCopy.title, info: { label: "Delta", unit: "s", unitDeclared: true }, load: () => series.delta(referenceId) };
}

function ValuesTable({ laps, names, columns, referenceId, axis, domain }: ValuesAtCursorProps) {
  const cursor = useCursorX();
  const loaded = useMemo(() => columns.map(column => ({ ...column, series: column.load() })), [columns]);
  const tolerance = domain ? (domain[1] - domain[0]) / 100 : 0;
  const rows = referenceFirst(laps.map(lap => ({ lap })), referenceId);
  if (cursor === undefined) return <p className={styles.muted}>{readoutCopy.noCursor}</p>;
  return <div className={styles.valuesScroll} role="region" aria-label={readoutCopy.valuesAtCursor} tabIndex={0}>
    <table className={styles.values}>
      <caption className={styles.valuesCaption}>{`${readoutCopy.atCursor} ${axisValueText(cursor, axis)}`}</caption>
      <thead><tr>
        <th scope="col">{readoutCopy.lap}</th>
        {loaded.map(column => <th key={column.key} scope="col">{column.title}</th>)}
      </tr></thead>
      <tbody>{rows.map(({ lap }) => <tr key={lap.lapId}>
        <th scope="row">{lapChipText(lap, lap.lapId === referenceId, names)}</th>
        {loaded.map(column => {
          const entry = column.series.find(item => item.lap.lapId === lap.lapId);
          const reference = column.key === "delta" && lap.lapId === referenceId;
          const text = reference ? uiCopy.referenceName
            : entry ? sampleText(sampleAt(entry.segments, cursor, tolerance), column.info) : readoutCopy.outside;
          return <td key={column.key}>{text}</td>;
        })}
      </tr>)}</tbody>
    </table>
  </div>;
}

export function ValuesAtCursor(props: ValuesAtCursorProps) {
  if (!props.laps.length || !props.columns.length) return null;
  return <Disclosure summary={readoutCopy.valuesAtCursor} className={styles.valuesDisclosure}>
    <ValuesTable {...props} />
  </Disclosure>;
}
