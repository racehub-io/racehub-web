import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { desktopQuery, useMediaQuery, phoneQuery } from "../app/useMediaQuery";
import { useDispatch } from "../modules/context";
import { DOMAIN_SELECTION, SELECT_COLOR, SELECT_PRIMARY_LAP, TRIGGER_LAP_SELECTION } from "../modules/race/actions";
import type { Lap } from "../types";
import type { AnalysisAxis } from "../components/Canvas/LineChartPanel/analysis";
import { panelOrder } from "./analyseModel";
import type { PanelEntry, PanelId } from "./analyseModel";
import { chartReasons, resolveChartChannel, channelAvailability } from "./channelCatalogue";
import type { ChannelAvailability, ChartReasons } from "./channelCatalogue";
import { channelDetails, channelTitle } from "./channelInfo";
import { activeLapOption } from "./lapList";
import type { ChannelInfo } from "./channelInfo";
import { analysisCursor } from "./cursorStore";
import { axisChangedText, clampRange } from "./rangeClamp";
import { useAnalyseData } from "./useAnalyseData";
import type { AnalyseData } from "./useAnalyseData";
import { deltaFocus, mapFocus, useAnalysisWorkspace } from "./useAnalysisWorkspace";
import type { AnalysisWorkspace, PresetKey } from "./useAnalysisWorkspace";
import type { WorkspaceCheck } from "./workspaceModel";
import type { XRange } from "./types";

export interface ChartModel {
  id: string;
  parameter: string;
  channel: string;
  info: ChannelInfo;
  title: string;
  collapsed: boolean;
  availability: ChannelAvailability;
  reasons?: ChartReasons;
  canUp: boolean;
  canDown: boolean;
}

export interface StatusLine {
  text: string;
  undo: boolean;
}

export type FinderMode = { kind: "add" } | { kind: "replace"; chartId: string };

export const analyseIds = {
  addChart: "analyse-add-chart",
  lapsToggle: "analyse-laps-toggle",
  lapsHide: "analyse-laps-hide",
  chartTitle: (chartId: string) => `chart-title-${chartId}`,
  panelTitle: (panel: PanelId) => `panel-title-${panel}`,
  move: (chartId: string, direction: -1 | 1) => `${chartId}:${direction < 0 ? "up" : "down"}`,
} as const;

export const coarseQuery = "(pointer: coarse)";

const panelFocusIds: Record<PanelId, string> = { delta: deltaFocus, map: mapFocus };

export function panelKey(panel: PanelEntry<ChartModel>): string {
  return panel.kind === "chart" ? panel.chart.id : panelFocusIds[panel.kind];
}

function focusLater(find: () => HTMLElement | null | undefined) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const element = find();
    if (element && document.activeElement !== element) element.focus();
  }));
}

function focusById(id: string) {
  focusLater(() => document.getElementById(id));
}

function chartModels(data: AnalyseData, workspace: AnalysisWorkspace): ChartModel[] {
  const keys = data.catalogue.keys;
  const visible = workspace.workspace.charts.filter(chart => workspace.visibleChartIds.includes(chart.id));
  return visible.map(chart => {
    const channel = resolveChartChannel(chart.parameter, keys);
    const info = channelDetails(channel, data.simulator);
    const availability = data.catalogue.items.find(item => item.key === channel)?.availability
      ?? channelAvailability([], channel, data.axis);
    const reasons = availability.state === "drawable" && availability.drawableLaps === availability.lapCount
      ? undefined : chartReasons(availability, info, data.names);
    return {
      id: chart.id, parameter: chart.parameter, channel, info, title: channelTitle(info), collapsed: chart.collapsed,
      availability, ...(reasons ? { reasons } : {}),
      canUp: workspace.canMove(chart.id, -1), canDown: workspace.canMove(chart.id, 1),
    };
  });
}

function useRangeClamp(data: AnalyseData, say: (text: string) => void) {
  const { dispatch } = useDispatch();
  const latest = useRef(data);
  latest.current = data;
  const seen = useRef<{ session?: string; key: string }>();
  useEffect(() => {
    const previous = seen.current;
    seen.current = { session: data.sessionId, key: data.lapKey };
    if (!previous || previous.session !== data.sessionId || previous.key === data.lapKey) return;
    const { domain, extent, axis } = latest.current;
    const change = clampRange(domain, extent, axis);
    if (change.kind === "clamped") dispatch({ type: DOMAIN_SELECTION, domain: change.range });
    if (change.kind === "cleared") dispatch({ type: DOMAIN_SELECTION, domain: undefined });
    if (change.kind === "clamped" || change.kind === "cleared") say(change.message);
  }, [data.lapKey, data.sessionId, dispatch, say]);
}

function useCursorReset(axis: AnalysisAxis, sessionId: string | undefined) {
  useEffect(() => { analysisCursor.clear(); }, [axis, sessionId]);
  useEffect(() => () => analysisCursor.clear(), []);
}

export function useAnalyseView() {
  const data = useAnalyseData();
  const { dispatch } = useDispatch();
  const workspace = useAnalysisWorkspace({ channelKeys: data.catalogue.keys, simulator: data.simulator });
  const [status, setStatus] = useState<StatusLine>({ text: "", undo: false });
  const [lapsShown, setLapsShown] = useState(true);
  const [lapsOpen, setLapsOpen] = useState(false);
  const [cursorMode, setCursorMode] = useState(false);
  const [hiddenListOpen, setHiddenListOpen] = useState(false);
  const isPhone = useMediaQuery(phoneQuery);
  const isDesktop = useMediaQuery(desktopQuery);
  const coarse = useMediaQuery(coarseQuery);
  const say = useCallback((text: string, undo = false) => setStatus({ text, undo }), []);
  useRangeClamp(data, say);
  useCursorReset(data.axis, data.sessionId);
  useEffect(() => { setStatus({ text: "", undo: false }); setHiddenListOpen(false); }, [data.sessionId]);

  const charts = useMemo(() => chartModels(data, workspace), [data, workspace]);
  const deltaShown = workspace.workspace.showDelta && data.delta.eligible;
  const mapShown = workspace.workspace.showMap && data.map.eligible;
  const panels: PanelEntry<ChartModel>[] = useMemo(() => panelOrder(charts, { delta: deltaShown, map: mapShown }, workspace.focus,
    panelFocusIds), [charts, deltaShown, mapShown, workspace.focus]);
  const focusActive = workspace.focus !== undefined && panels.length === 1 && panelKey(panels[0]) === workspace.focus;

  const setAxis = useCallback((axis: AnalysisAxis) => {
    if (axis === data.axis) return;
    const message = axisChangedText(axis, { range: data.domain !== undefined, cursor: analysisCursor.getSnapshot().x !== undefined });
    dispatch({ type: "SET_ANALYSIS_AXIS", axis });
    analysisCursor.clear();
    say(message);
  }, [data.axis, data.domain, dispatch, say]);

  const setRange = useCallback((range: XRange | undefined) => {
    dispatch({ type: DOMAIN_SELECTION, domain: range });
  }, [dispatch]);

  const toggleLap = useCallback((lap: Lap) => dispatch({ type: TRIGGER_LAP_SELECTION, lap }), [dispatch]);
  const setReference = useCallback((lapId: string) => dispatch({ type: SELECT_PRIMARY_LAP, primaryLapId: lapId }), [dispatch]);
  const setColour = useCallback((lapId: string, color: string) => dispatch({ type: SELECT_COLOR, lapId, color }), [dispatch]);

  const finderCheck = useCallback((mode: FinderMode, parameter: string): WorkspaceCheck => mode.kind === "add"
    ? workspace.addCheck(parameter) : workspace.replaceCheck(mode.chartId, parameter), [workspace]);

  const pickChannel = useCallback((mode: FinderMode, parameter: string): boolean => {
    if (mode.kind === "add") {
      const result = workspace.addChart(parameter);
      if (!result.ok) { say(result.reason); return false; }
      say(result.message);
      const added = result.workspace.charts[result.workspace.charts.length - 1];
      if (added) focusById(analyseIds.chartTitle(added.id));
      return true;
    }
    const result = workspace.replaceChart(mode.chartId, parameter);
    if (!result.ok) { say(result.reason); return false; }
    say(result.message);
    focusById(analyseIds.chartTitle(mode.chartId));
    return true;
  }, [workspace, say]);

  const removeChart = useCallback((chartId: string) => {
    const result = workspace.removeChart(chartId);
    say(result.message);
    focusById(result.nextChartId ? analyseIds.chartTitle(result.nextChartId) : analyseIds.addChart);
  }, [workspace, say]);

  const moveChart = useCallback((chartId: string, direction: -1 | 1) => {
    workspace.moveChart(chartId, direction);
    const key = analyseIds.move(chartId, direction);
    focusLater(() => document.querySelector<HTMLElement>(`[data-move="${key}"]`));
  }, [workspace]);

  const setPanelShown = useCallback((panel: PanelId, on: boolean) => {
    workspace.setPanelShown(panel, on);
    if (on) focusById(analyseIds.panelTitle(panel));
  }, [workspace]);

  const removePanel = useCallback((panel: PanelId) => {
    workspace.setPanelShown(panel, false);
    const next = panels[panels.findIndex(item => item.kind === panel) + 1];
    focusById(next?.kind === "chart" ? analyseIds.chartTitle(next.chart.id) : next ? analyseIds.panelTitle(next.kind) : analyseIds.addChart);
  }, [workspace, panels]);

  const applyPreset = useCallback((key: PresetKey) => {
    const result = workspace.applyPreset(key);
    if (result.ok) say(result.message, true); else say(result.reason);
  }, [workspace, say]);

  const resetWorkspace = useCallback(() => say(workspace.resetWorkspace(), true), [workspace, say]);
  const undo = useCallback(() => {
    const message = workspace.undoLast();
    if (message) say(message);
  }, [workspace, say]);
  const removeHidden = useCallback(() => {
    const result = workspace.removeHidden();
    say(result.ok ? result.message : result.reason);
    setHiddenListOpen(false);
    if (!result.ok) return;
    const first = panels[0];
    focusById(first?.kind === "chart" ? analyseIds.chartTitle(first.chart.id) : first ? analyseIds.panelTitle(first.kind) : analyseIds.addChart);
  }, [workspace, say, panels]);

  const hideLaps = useCallback(() => {
    setLapsShown(false);
    focusById(analyseIds.lapsToggle);
  }, []);

  const showLaps = useCallback(() => {
    setLapsShown(true);
    focusLater(() => document.querySelector<HTMLElement>(activeLapOption) ?? document.getElementById(analyseIds.lapsHide));
  }, []);

  const toggleFocus = useCallback((target: string) => {
    workspace.toggleFocus(target);
  }, [workspace]);

  return {
    data, workspace, charts, panels, status, say, deltaShown, mapShown, focusActive,
    layout: { isPhone, isDesktop, coarse },
    laps: { shown: lapsShown, setShown: setLapsShown, open: lapsOpen, setOpen: setLapsOpen },
    cursorMode, setCursorMode, hiddenListOpen, setHiddenListOpen,
    actions: {
      setAxis, setRange, toggleLap, setReference, setColour, finderCheck, pickChannel, removeChart, moveChart, setPanelShown,
      removePanel, applyPreset, resetWorkspace, undo, removeHidden, toggleFocus, hideLaps, showLaps,
    },
  };
}

export type AnalyseView = ReturnType<typeof useAnalyseView>;
