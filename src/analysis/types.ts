import type { AnalysisRow } from "../components/Canvas/LineChartPanel/analysis";
import type { Lap } from "../types";

export interface LapRows {
  lap: Lap;
  rows: AnalysisRow[];
}

export interface XRange {
  x0: number;
  x1: number;
}
