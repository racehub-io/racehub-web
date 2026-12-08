import React, { RefObject, useEffect, useMemo } from "react";
import type { AnalysisAxis } from "./LineChartPanel/analysis";
import type { ChannelInfo } from "../../analysis/channelInfo";
import { useCursor } from "../../analysis/cursorStore";
import { readout, readoutCopy, readoutSentence } from "../../analysis/cursorReadout";
import type { SharedNames } from "../../analysis/lapLabels";
import type { LapSeries } from "../../analysis/seriesCache";
import { useThrottledAnnounce } from "../../analysis/useThrottledAnnounce";
import styles from "./LineChartPanel/LineChartPanel.module.scss";

export interface CursorReadoutProps {
  series: LapSeries[];
  info: ChannelInfo;
  axis: AnalysisAxis;
  title: string;
  referenceId?: string;
  names: SharedNames;
  tolerance: number;
  sliderRef: RefObject<HTMLDivElement>;
}

function useReadout({ series, info, axis, title, referenceId, names, tolerance, sliderRef }: CursorReadoutProps) {
  const cursor = useCursor();
  const announce = useThrottledAnnounce();
  const value = useMemo(() => cursor.x === undefined ? undefined : readout(series, cursor.x, axis, info, referenceId, tolerance, names),
    [series, cursor.x, axis, info, referenceId, tolerance, names]);
  useEffect(() => {
    if (cursor.source !== "keyboard" || !value || document.activeElement !== sliderRef.current) return;
    announce(readoutSentence(title, value));
  }, [cursor.sequence, cursor.source, value, title, sliderRef, announce]);
  return value;
}

export function CursorReadout(props: CursorReadoutProps) {
  const value = useReadout(props);
  return <div className={styles.readout}>
    <span className={styles.readoutKey}>{readoutCopy.atCursor}</span>
    {value ? <>
      <span className={styles.readoutX}>{value.xText}</span>
      {value.lines.map(line => <span key={line.lapId} className={styles.readoutLine} data-state={line.state}>
        {line.value === undefined ? line.text : <><span>{line.label}</span> <strong>{line.value}</strong></>}
      </span>)}
    </> : <span className={styles.readoutHint}>{readoutCopy.noCursor}</span>}
  </div>;
}
