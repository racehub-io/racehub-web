import type { AnalysisAxis } from "./analysis";
import type { ChannelInfo } from "../../../analysis/channelInfo";
import type { SharedNames } from "../../../analysis/lapLabels";
import type { Extent } from "../../../analysis/rangeClamp";
import type { LapSeries } from "../../../analysis/seriesCache";
import type { SeriesStyle } from "../../../analysis/seriesColours";
import type { XRange } from "../../../analysis/types";

export type PlotSize = "normal" | "focus" | "delta";

export interface PlotContext {
  styles: Record<string, SeriesStyle>;
  names: SharedNames;
  referenceId?: string;
  axis: AnalysisAxis;
  extent?: Extent;
  range?: XRange;
  cursorMode: boolean;
  onRange(range: XRange | undefined): void;
  onMessage(text: string): void;
}

export interface Props extends PlotContext {
  load(): LapSeries[];
  info: ChannelInfo;
  title: string;
  size: PlotSize;
  zeroLine?: boolean;
  onFocusToggle?(): void;
}

export interface PlotProps extends Omit<Props, "load"> {
  series: LapSeries[];
}
