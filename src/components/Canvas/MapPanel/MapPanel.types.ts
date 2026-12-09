import type { AnalysisAxis } from "../LineChartPanel/analysis";
import type { Domain } from "../../../analysis/axisTicks";
import type { SharedNames } from "../../../analysis/lapLabels";
import type { MapEligibility, MapTrack } from "../../../analysis/mapEligibility";
import type { SeriesStyle } from "../../../analysis/seriesColours";
import type { XRange } from "../../../analysis/types";
import type { PanelFrameProps } from "../LineChartPanel/ChartPanels";

export interface Props extends PanelFrameProps {
  collapsed: boolean;
  tracks: MapTrack[];
  names: SharedNames;
  map: MapEligibility;
  styles: Record<string, SeriesStyle>;
  referenceId?: string;
  range?: XRange;
  domain?: Domain;
  axis: AnalysisAxis;
}

export interface View {
  zoom: number;
  panX: number;
  panY: number;
}
