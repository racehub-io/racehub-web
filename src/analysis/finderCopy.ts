import { formatCount } from "../app/format.ts";
import type { AnalysisAxis } from "../components/Canvas/LineChartPanel/analysis";
import { axisDetails } from "./channelInfo.ts";

export const finderCopy = {
  addTitle: "Add a chart",
  replaceTitle: (title: string) => `Replace the channel in ${title}`,
  search: "Find a channel",
  searchHint: "Label or key",
  recommended: "Recommended",
  current: "This chart shows it now.",
  count: (count: number, axis: AnalysisAxis) =>
    `${formatCount(count)} recorded ${count === 1 ? "channel" : "channels"}. Availability is for the ${axisDetails(axis).label} axis.`,
  noMatch: (query: string) => `No channel matches '${query}'.`,
} as const;
