import type { AnalysisAxis } from "../components/Canvas/LineChartPanel/analysis";
import { axisDetails, axisValueText } from "./channelInfo.ts";
import { rangeText } from "./rangeClamp.ts";
import type { XRange } from "./types";

export const plotCopy = {
  cursor: (title: string) => `${title} cursor`,
  noCursor: "No cursor",
  keys: "Left and Right move the cursor. Shift moves it further. Home and End go to the ends. Enter marks a range. Delete clears the range. F focuses the chart.",
  rangeStart: (x: number, axis: AnalysisAxis) => `Range start at ${axisValueText(x, axis)}. Press Enter again to set the end, or Escape to cancel.`,
  rangeSet: (range: XRange, axis: AnalysisAxis) => `Range set to ${rangeText(range, axis)}.`,
  rangeCancelled: "Range selection cancelled.",
  rangeCleared: "Range cleared.",
  rangeSame: "Choose two different points for the range.",
  image: (title: string, axis: AnalysisAxis) => `${title} by ${axisDetails(axis).title}. The readout below the chart lists the values at the cursor.`,
  statsTitle: (label: string) => `Range stats (${label})`,
  dots: "Single recorded samples show as dots. Lines connect recorded samples only.",
} as const;
