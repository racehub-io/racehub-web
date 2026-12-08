import { channelDetails } from "./channelInfo.ts";

export const viewMenuCopy = {
  label: "View",
  sheetTitle: "View",
  presets: "Chart sets",
  reset: "Reset workspace",
  resetDetail: "Speed only. Recordings are unchanged.",
  noLaps: "Select a lap first.",
} as const;

export function presetDescription(channels: readonly string[], simulator?: string): string {
  const labels = channels.filter(channel => channel !== "steer_angle").map(channel => channelDetails(channel, simulator).label);
  return `${labels.join(", ")}. Replaces the current charts.`;
}
