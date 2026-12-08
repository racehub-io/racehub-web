import { useMemo, useRef } from "react";
import { useSelector } from "react-redux";
import { axisValue, finite, numericExtent } from "../components/Canvas/LineChartPanel/analysis";
import type { AnalysisAxis, AnalysisRow } from "../components/Canvas/LineChartPanel/analysis";
import { useStore } from "../modules/context";
import type { RootState } from "../modules/store";
import type { Lap, Session } from "../types";
import type { OpenEntry, OpenSlotState } from "../workspace/openSlot";
import { useOpenSession } from "../workspace/useOpenSession";
import { buildChannelCatalogue, groupLapRows, indexLapChannels } from "./channelCatalogue";
import type { ChannelCatalogue } from "./channelCatalogue";
import { deltaCopy, deltaEligibility } from "./deltaEligibility";
import type { DeltaEligibility } from "./deltaEligibility";
import { sharedNames } from "./lapLabels";
import type { SharedNames } from "./lapLabels";
import { parquetReportsValidity, rowsReportPitStatus, rowsReportValidity } from "./lapStates";
import type { LapStateContext } from "./lapStates";
import { mapCopy, mapEligibility, mapTracks } from "./mapEligibility";
import type { MapEligibility, MapTrack } from "./mapEligibility";
import { parquetReadPhase, readPending } from "./parquetRead";
import type { ParquetReadPhase } from "./parquetRead";
import type { Extent } from "./rangeClamp";
import { createSeriesCache } from "./seriesCache";
import type { SeriesCache } from "./seriesCache";
import { seriesStyles } from "./seriesColours";
import type { SeriesStyle } from "./seriesColours";
import type { LapRows, XRange } from "./types";

export interface AnalyseData {
  slot: OpenSlotState;
  entry?: OpenEntry;
  session?: Session;
  sessionId?: string;
  simulator?: string;
  format: "json" | "parquet";
  axis: AnalysisAxis;
  domain?: XRange;
  selectedLaps: Lap[];
  selectedIds: string[];
  referenceId?: string;
  colours: Record<string, string>;
  styles: Record<string, SeriesStyle>;
  laps: LapRows[];
  lapKey: string;
  readPhase: ParquetReadPhase;
  readError: string;
  readProgress: string;
  pending: boolean;
  firstRead: boolean;
  catalogue: ChannelCatalogue;
  extent?: Extent;
  delta: DeltaEligibility;
  tracks: MapTrack[];
  map: MapEligibility;
  series: SeriesCache;
  lapContext: LapStateContext;
  names: SharedNames;
}

const noLaps: LapRows[] = [];

function useLastSettled(value: LapRows[], pending: boolean, key: string | undefined): LapRows[] {
  const last = useRef<{ key: string | undefined; value: LapRows[] }>();
  if (!pending) last.current = { key, value };
  const settled = last.current;
  return settled && settled.key === key ? settled.value : noLaps;
}

function entryFormat(entry: OpenEntry | undefined): "json" | "parquet" {
  return entry?.kind === "library" ? entry.format : "json";
}

function axisExtent(laps: readonly LapRows[], axis: AnalysisAxis): Extent | undefined {
  const values: number[] = [];
  laps.forEach(entry => entry.rows.forEach(row => {
    const value = axisValue(row, axis);
    if (finite(value)) values.push(value);
  }));
  return numericExtent(values);
}

export function useAnalyseData(): AnalyseData {
  const { store } = useStore();
  const { state: slot, readStatus } = useOpenSession();
  const rows: AnalysisRow[] = useSelector((state: RootState) => state.race.laps);
  const entry = slot.status === "open" ? slot.entry : undefined;
  const session = entry ? store.selectedSession : undefined;
  const sessionId = session?.uniqueSessionId;
  const simulator = session?.simulator;
  const format = entryFormat(entry);
  const axis: AnalysisAxis = store.analysisAxis === "time" ? "time" : "distance";
  const selectedLaps = useMemo(() => Object.values(store.selectedLaps), [store.selectedLaps]);
  const selectedIds = useMemo(() => selectedLaps.map(lap => lap.lapId), [selectedLaps]);
  const current = useMemo(() => groupLapRows(rows, selectedLaps), [rows, selectedLaps]);
  const readPhase = format === "parquet" ? parquetReadPhase(readStatus) : "idle";
  const missing = format === "parquet" ? current.filter(item => !item.rows.length).length : 0;
  const pending = format === "parquet" && readPending(readPhase, missing);
  const laps = useLastSettled(current, pending, sessionId);
  const lapKey = useMemo(() => laps.map(item => item.lap.lapId).join("\n"), [laps]);
  const firstRead = pending && !laps.some(item => item.rows.length > 0);
  const index = useMemo(() => indexLapChannels(laps), [laps]);
  const catalogue = useMemo(() => buildChannelCatalogue(index, axis, simulator), [index, axis, simulator]);
  const extent = useMemo(() => axisExtent(laps, axis), [laps, axis]);
  const referenceId = store.primaryLapId;
  const localLaps = session?.localLaps;
  const names = useMemo(() => sharedNames(localLaps ?? []), [localLaps]);
  const delta = useMemo(() => firstRead ? { eligible: false, axis, reason: deltaCopy.reading, laps: [] }
    : deltaEligibility(laps, referenceId, axis, names), [firstRead, laps, referenceId, axis, names]);
  const tracks = useMemo(() => mapTracks(laps, axis), [laps, axis]);
  const map = useMemo(() => firstRead ? { eligible: false, reason: mapCopy.reading } : mapEligibility(tracks, simulator), [firstRead, tracks, simulator]);
  const series = useMemo(() => createSeriesCache(laps, axis), [laps, axis]);
  const styles = useMemo(() => seriesStyles(selectedIds, store.selectedLapsColors, referenceId),
    [selectedIds, store.selectedLapsColors, referenceId]);
  const parquetColumns = entry?.kind === "library" ? entry.parquet?.index.columns : undefined;
  const lapContext = useMemo<LapStateContext>(() => format === "parquet"
    ? { simulator, format, validityReported: parquetReportsValidity(parquetColumns ?? []) }
    : { simulator, format, validityReported: rowsReportValidity(rows), pitStatusReported: rowsReportPitStatus(rows) },
  [format, simulator, parquetColumns, rows]);
  const domain = store.domain;
  const colours = store.selectedLapsColors;
  const readError = readStatus.error;
  const readProgress = readStatus.progress;
  return useMemo(() => ({
    slot, entry, session, sessionId, simulator, format, axis, domain, selectedLaps, selectedIds, referenceId,
    colours, styles, laps, lapKey, readPhase, readError, readProgress, pending, firstRead, catalogue, extent, delta, tracks, map, series,
    lapContext, names,
  }), [slot, entry, session, sessionId, simulator, format, axis, domain, selectedLaps, selectedIds, referenceId, colours, styles, laps, lapKey,
    readPhase, readError, readProgress, pending, firstRead, catalogue, extent, delta, tracks, map, series, lapContext, names]);
}
