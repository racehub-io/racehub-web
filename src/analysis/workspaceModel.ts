import type { WorkspaceChart, WorkspaceSettings } from "../components/Canvas/config";
import { resolveChartChannel } from "./channelCatalogue.ts";
import { channelDetails } from "./channelInfo.ts";

export type MoveDirection = -1 | 1;
export type PanelId = "delta" | "map";

export interface WorkspaceContext {
  visibleIds: readonly string[];
  keys: readonly string[];
  limit: number;
  simulator?: string;
}

export type WorkspaceCheck = { ok: true } | { ok: false; reason: string };
export type WorkspaceChange = { ok: true; workspace: WorkspaceSettings; message: string } | { ok: false; reason: string };

export interface RemoveResult {
  workspace: WorkspaceSettings;
  message: string;
  nextChartId?: string;
}

export const chartIdPattern = /^[a-zA-Z0-9-]{1,80}$/;

const plural = (count: number, word: string) => `${count} ${count === 1 ? word : `${word}s`}`;

export const workspaceCopy = {
  added: (label: string) => `Added ${label}.`,
  alreadyShown: (label: string) => `${label} is already in another chart.`,
  noValues: (label: string) => `${label} has no values in the selected laps.`,
  limitReached: (limit: number) => `The workspace holds ${limit} charts. Remove one to add another.`,
  hiddenFull: (limit: number) => `The workspace holds ${limit} charts, some of them hidden. Remove a hidden chart to add another.`,
  replaced: (label: string) => `The chart now shows ${label}.`,
  chartGone: "This chart is no longer in the workspace.",
  removed: (label: string) => `Removed ${label}.`,
  presetReplaced: (count: number) => `Replaced ${plural(count, "chart")}.`,
  presetOpened: (label: string) => `Opened ${label}.`,
  presetEmpty: "None of these channels have values in the selected laps.",
  reset: "Workspace reset to Speed. Recordings are unchanged.",
  restored: "Restored the previous charts.",
  hidden: (count: number) => `${plural(count, "chart")} hidden: no values for these laps.`,
  removedHidden: (count: number) => `Removed ${plural(count, "hidden chart")}.`,
  storageUnavailable: "Workspace changes apply to this visit. Browser storage is unavailable.",
  layoutChanged: "The workspace layout has changed. Recordings and lap selections are kept.",
} as const;

const labelOf = (parameter: string, simulator?: string) => channelDetails(parameter, simulator).label;

export function chartIdFor(parameter: string, takenIds: readonly string[], prefix = "preset"): string {
  const base = `${prefix}-${parameter.replace(/[^a-zA-Z0-9-]/g, "-")}`.slice(0, 72);
  if (!takenIds.includes(base)) return base;
  let suffix = 2;
  while (takenIds.includes(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

export function shownChannels(workspace: WorkspaceSettings, keys: readonly string[], exceptId?: string): string[] {
  return workspace.charts.filter(chart => chart.id !== exceptId).map(chart => resolveChartChannel(chart.parameter, keys));
}

export function visibleChartIds(workspace: WorkspaceSettings, keys: readonly string[]): string[] {
  return workspace.charts.filter(chart => keys.includes(resolveChartChannel(chart.parameter, keys))).map(chart => chart.id);
}

export function visibleCount(workspace: WorkspaceSettings, visibleIds: readonly string[]): number {
  return workspace.charts.filter(chart => visibleIds.includes(chart.id)).length;
}

export function addCheck(workspace: WorkspaceSettings, parameter: string, context: WorkspaceContext): WorkspaceCheck {
  const label = labelOf(parameter, context.simulator);
  if (!context.keys.includes(parameter)) return { ok: false, reason: workspaceCopy.noValues(label) };
  if (shownChannels(workspace, context.keys).includes(resolveChartChannel(parameter, context.keys))) {
    return { ok: false, reason: workspaceCopy.alreadyShown(label) };
  }
  if (visibleCount(workspace, context.visibleIds) >= context.limit) return { ok: false, reason: workspaceCopy.limitReached(context.limit) };
  if (workspace.charts.length >= context.limit) return { ok: false, reason: workspaceCopy.hiddenFull(context.limit) };
  return { ok: true };
}

export function addChart(workspace: WorkspaceSettings, parameter: string, id: string, context: WorkspaceContext): WorkspaceChange {
  const check = addCheck(workspace, parameter, context);
  if (!check.ok) return check;
  const chartId = chartIdPattern.test(id) && !workspace.charts.some(chart => chart.id === id)
    ? id : chartIdFor(parameter, workspace.charts.map(chart => chart.id), "chart");
  return {
    ok: true, message: workspaceCopy.added(labelOf(parameter, context.simulator)),
    workspace: { ...workspace, charts: [...workspace.charts, { id: chartId, parameter, collapsed: false }] },
  };
}

export function replaceCheck(workspace: WorkspaceSettings, chartId: string, parameter: string, context: WorkspaceContext): WorkspaceCheck {
  const label = labelOf(parameter, context.simulator);
  if (!workspace.charts.some(chart => chart.id === chartId)) return { ok: false, reason: workspaceCopy.chartGone };
  if (!context.keys.includes(parameter)) return { ok: false, reason: workspaceCopy.noValues(label) };
  if (shownChannels(workspace, context.keys, chartId).includes(resolveChartChannel(parameter, context.keys))) {
    return { ok: false, reason: workspaceCopy.alreadyShown(label) };
  }
  return { ok: true };
}

export function replaceChart(workspace: WorkspaceSettings, chartId: string, parameter: string, context: WorkspaceContext): WorkspaceChange {
  const check = replaceCheck(workspace, chartId, parameter, context);
  if (!check.ok) return check;
  return {
    ok: true, message: workspaceCopy.replaced(labelOf(parameter, context.simulator)),
    workspace: { ...workspace, charts: workspace.charts.map(chart => chart.id === chartId ? { ...chart, parameter } : chart) },
  };
}

export function removeChart(workspace: WorkspaceSettings, chartId: string, visibleIds: readonly string[], simulator?: string): RemoveResult {
  const index = workspace.charts.findIndex(chart => chart.id === chartId);
  if (index < 0) return { workspace, message: "" };
  const next = workspace.charts.slice(index + 1).find(chart => visibleIds.includes(chart.id));
  return {
    workspace: { ...workspace, charts: workspace.charts.filter(chart => chart.id !== chartId) },
    message: workspaceCopy.removed(labelOf(workspace.charts[index].parameter, simulator)),
    ...(next ? { nextChartId: next.id } : {}),
  };
}

export function updateChart(workspace: WorkspaceSettings, chartId: string, patch: Partial<Omit<WorkspaceChart, "id">>): WorkspaceSettings {
  if (!workspace.charts.some(chart => chart.id === chartId)) return workspace;
  return { ...workspace, charts: workspace.charts.map(chart => chart.id === chartId ? { ...chart, ...patch } : chart) };
}

export function toggleCollapsed(workspace: WorkspaceSettings, chartId: string): WorkspaceSettings {
  const chart = workspace.charts.find(item => item.id === chartId);
  return chart ? updateChart(workspace, chartId, { collapsed: !chart.collapsed }) : workspace;
}

export function moveTarget(workspace: WorkspaceSettings, chartId: string, direction: MoveDirection, visibleIds: readonly string[]): number | undefined {
  const index = workspace.charts.findIndex(chart => chart.id === chartId);
  if (index < 0 || !visibleIds.includes(chartId)) return undefined;
  for (let next = index + direction; next >= 0 && next < workspace.charts.length; next += direction) {
    if (visibleIds.includes(workspace.charts[next].id)) return next;
  }
  return undefined;
}

export function canMove(workspace: WorkspaceSettings, chartId: string, direction: MoveDirection, visibleIds: readonly string[]): boolean {
  return moveTarget(workspace, chartId, direction, visibleIds) !== undefined;
}

export function moveChart(workspace: WorkspaceSettings, chartId: string, direction: MoveDirection, visibleIds: readonly string[]): WorkspaceSettings {
  const target = moveTarget(workspace, chartId, direction, visibleIds);
  if (target === undefined) return workspace;
  const index = workspace.charts.findIndex(chart => chart.id === chartId);
  const charts = [...workspace.charts];
  [charts[index], charts[target]] = [charts[target], charts[index]];
  return { ...workspace, charts };
}

export function presetChannels(channels: readonly string[], keys: readonly string[]): string[] {
  return channels.filter(parameter => keys.includes(parameter) && (parameter !== "steer_angle" || !keys.includes("steer")));
}

export function applyPreset(workspace: WorkspaceSettings, preset: { label: string; channels: readonly string[] }, keys: readonly string[], limit: number): WorkspaceChange {
  const chosen = presetChannels(preset.channels, keys).slice(0, limit);
  if (!chosen.length) return { ok: false, reason: workspaceCopy.presetEmpty };
  const charts = chosen.reduce<WorkspaceChart[]>((list, parameter) =>
    [...list, { id: chartIdFor(parameter, list.map(chart => chart.id)), parameter, collapsed: false }], []);
  const replaced = workspace.charts.length;
  return {
    ok: true, workspace: { ...workspace, charts },
    message: replaced ? workspaceCopy.presetReplaced(replaced) : workspaceCopy.presetOpened(preset.label),
  };
}

export function hiddenCharts(workspace: WorkspaceSettings, visibleIds: readonly string[]): WorkspaceChart[] {
  return workspace.charts.filter(chart => !visibleIds.includes(chart.id));
}

export function removeHiddenCharts(workspace: WorkspaceSettings, visibleIds: readonly string[]): WorkspaceChange {
  const hidden = hiddenCharts(workspace, visibleIds).length;
  if (!hidden) return { ok: false, reason: workspaceCopy.hidden(0) };
  return {
    ok: true, message: workspaceCopy.removedHidden(hidden),
    workspace: { ...workspace, charts: workspace.charts.filter(chart => visibleIds.includes(chart.id)) },
  };
}

export function setPanel(workspace: WorkspaceSettings, panel: PanelId, on: boolean): WorkspaceSettings {
  return panel === "delta" ? { ...workspace, showDelta: on } : { ...workspace, showMap: on };
}

export function isValidWorkspace(workspace: WorkspaceSettings, limit: number): boolean {
  const ids = workspace.charts.map(chart => chart.id);
  return typeof workspace.showDelta === "boolean" && typeof workspace.showMap === "boolean" &&
    workspace.charts.length <= limit && new Set(ids).size === ids.length &&
    workspace.charts.every(chart => chartIdPattern.test(chart.id) && chart.parameter.length > 0 &&
      chart.parameter.length <= 100 && typeof chart.collapsed === "boolean");
}
