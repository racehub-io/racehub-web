import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { chartLimit, defaultWorkspace, presets, readWorkspace } from "../components/Canvas/config";
import type { WorkspaceChart, WorkspaceSettings } from "../components/Canvas/config";
import { browserOnly } from "../runtime";
import {
  addChart as addToWorkspace, addCheck as checkAdd, applyPreset as applyWorkspacePreset, canMove as canMoveChart, hiddenCharts,
  isValidWorkspace, moveChart as moveInWorkspace, removeChart as removeFromWorkspace, removeHiddenCharts,
  replaceChart as replaceInWorkspace, replaceCheck as checkReplace, setPanel, toggleCollapsed, updateChart, visibleChartIds,
  workspaceCopy,
} from "./workspaceModel";
import type { MoveDirection, PanelId, WorkspaceChange, WorkspaceCheck, WorkspaceContext } from "./workspaceModel";

export const workspaceStorageKey = browserOnly ? "racehub:workspace:pages:v2" : "racehub:workspace:local:v2";
export const legacyLayoutKey = browserOnly ? "racehub:layout:pages:v1" : "racehub:layout:v1";
export const deltaFocus = "panel:delta";
export const mapFocus = "panel:map";

export type PresetKey = keyof typeof presets;

export interface AnalysisWorkspaceInput {
  channelKeys: readonly string[];
  simulator?: string;
}

export interface AnalysisWorkspace {
  workspace: WorkspaceSettings;
  visibleChartIds: string[];
  hiddenCharts: WorkspaceChart[];
  focus: string | undefined;
  panelCollapsed: Record<PanelId, boolean>;
  notice: string;
  undo: { message: string } | undefined;
  addCheck(parameter: string): WorkspaceCheck;
  addChart(parameter: string): WorkspaceChange;
  replaceCheck(chartId: string, parameter: string): WorkspaceCheck;
  replaceChart(chartId: string, parameter: string): WorkspaceChange;
  removeChart(chartId: string): { message: string; nextChartId?: string };
  toggleCollapse(chartId: string): void;
  toggleFocus(target: string): void;
  exitFocus(): void;
  canMove(chartId: string, direction: MoveDirection): boolean;
  moveChart(chartId: string, direction: MoveDirection): void;
  applyPreset(key: PresetKey): WorkspaceChange;
  resetWorkspace(): string;
  undoLast(): string | undefined;
  setPanelShown(panel: PanelId, on: boolean): void;
  togglePanelCollapse(panel: PanelId): void;
  removeHidden(): WorkspaceChange;
  clearNotice(): void;
}

interface WorkspaceState {
  workspace: WorkspaceSettings;
  focus?: string;
  undo?: { workspace: WorkspaceSettings; message: string };
  panelCollapsed: Record<PanelId, boolean>;
}

const panelFocus = (panel: PanelId) => panel === "delta" ? deltaFocus : mapFocus;

function initialNotice(): string {
  try {
    return !localStorage.getItem(workspaceStorageKey) && localStorage.getItem(legacyLayoutKey) ? workspaceCopy.layoutChanged : "";
  } catch {
    return "";
  }
}

function newChartId(): string {
  return `chart-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useAnalysisWorkspace(input: AnalysisWorkspaceInput): AnalysisWorkspace {
  const [state, setState] = useState<WorkspaceState>(() => ({
    workspace: readWorkspace(workspaceStorageKey), panelCollapsed: { delta: false, map: false },
  }));
  const [notice, setNotice] = useState(initialNotice);
  const stateRef = useRef(state);
  const inputRef = useRef(input);
  inputRef.current = input;

  useEffect(() => {
    try { localStorage.setItem(workspaceStorageKey, JSON.stringify(state.workspace)); }
    catch { setNotice(workspaceCopy.storageUnavailable); }
  }, [state.workspace]);

  const commit = useCallback((next: WorkspaceState) => {
    if (!isValidWorkspace(next.workspace, chartLimit)) return false;
    stateRef.current = next;
    setState(next);
    return true;
  }, []);

  const context = useCallback((): WorkspaceContext => ({
    visibleIds: visibleChartIds(stateRef.current.workspace, inputRef.current.channelKeys), keys: inputRef.current.channelKeys,
    limit: chartLimit, simulator: inputRef.current.simulator,
  }), []);

  const change = useCallback((result: WorkspaceChange, patch: Partial<WorkspaceState> = {}): WorkspaceChange => {
    if (!result.ok) return result;
    const current = stateRef.current;
    return commit({ ...current, undo: undefined, ...patch, workspace: result.workspace }) ? result : { ok: false, reason: workspaceCopy.chartGone };
  }, [commit]);

  const addCheck = useCallback((parameter: string) => checkAdd(stateRef.current.workspace, parameter, context()), [context]);
  const addChart = useCallback((parameter: string) =>
    change(addToWorkspace(stateRef.current.workspace, parameter, newChartId(), context()), { focus: undefined }), [change, context]);
  const replaceCheck = useCallback((chartId: string, parameter: string) =>
    checkReplace(stateRef.current.workspace, chartId, parameter, context()), [context]);
  const replaceChart = useCallback((chartId: string, parameter: string) =>
    change(replaceInWorkspace(stateRef.current.workspace, chartId, parameter, context())), [change, context]);

  const removeChart = useCallback((chartId: string) => {
    const current = stateRef.current;
    const { visibleIds, simulator } = context();
    const result = removeFromWorkspace(current.workspace, chartId, visibleIds, simulator);
    commit({ ...current, undo: undefined, workspace: result.workspace, focus: current.focus === chartId ? undefined : current.focus });
    return result.nextChartId ? { message: result.message, nextChartId: result.nextChartId } : { message: result.message };
  }, [commit, context]);

  const toggleCollapse = useCallback((chartId: string) => {
    const current = stateRef.current;
    commit({ ...current, undo: undefined, workspace: toggleCollapsed(current.workspace, chartId) });
  }, [commit]);

  const toggleFocus = useCallback((target: string) => {
    const current = stateRef.current;
    const leaving = current.focus === target;
    const panel: PanelId | undefined = target === deltaFocus ? "delta" : target === mapFocus ? "map" : undefined;
    commit({
      ...current,
      focus: leaving ? undefined : target,
      workspace: leaving || panel ? current.workspace : updateChart(current.workspace, target, { collapsed: false }),
      panelCollapsed: panel && !leaving ? { ...current.panelCollapsed, [panel]: false } : current.panelCollapsed,
    });
  }, [commit]);

  const exitFocus = useCallback(() => {
    const current = stateRef.current;
    if (current.focus !== undefined) commit({ ...current, focus: undefined });
  }, [commit]);

  const canMove = useCallback((chartId: string, direction: MoveDirection) =>
    canMoveChart(stateRef.current.workspace, chartId, direction, context().visibleIds), [context]);

  const moveChart = useCallback((chartId: string, direction: MoveDirection) => {
    const current = stateRef.current;
    const workspace = moveInWorkspace(current.workspace, chartId, direction, context().visibleIds);
    if (workspace !== current.workspace) commit({ ...current, undo: undefined, workspace });
  }, [commit, context]);

  const applyPreset = useCallback((key: PresetKey) => {
    const current = stateRef.current;
    const result = applyWorkspacePreset(current.workspace, presets[key], inputRef.current.channelKeys, chartLimit);
    return result.ok ? change(result, { focus: undefined, undo: { workspace: current.workspace, message: result.message } }) : result;
  }, [change]);

  const resetWorkspace = useCallback(() => {
    const current = stateRef.current;
    commit({ ...current, workspace: defaultWorkspace, focus: undefined, undo: { workspace: current.workspace, message: workspaceCopy.reset } });
    return workspaceCopy.reset;
  }, [commit]);

  const undoLast = useCallback(() => {
    const current = stateRef.current;
    if (!current.undo) return undefined;
    return commit({ ...current, workspace: current.undo.workspace, undo: undefined, focus: undefined }) ? workspaceCopy.restored : undefined;
  }, [commit]);

  const setPanelShown = useCallback((panel: PanelId, on: boolean) => {
    const current = stateRef.current;
    commit({
      ...current, undo: undefined, workspace: setPanel(current.workspace, panel, on),
      focus: !on && current.focus === panelFocus(panel) ? undefined : current.focus,
    });
  }, [commit]);

  const togglePanelCollapse = useCallback((panel: PanelId) => {
    const current = stateRef.current;
    commit({ ...current, panelCollapsed: { ...current.panelCollapsed, [panel]: !current.panelCollapsed[panel] } });
  }, [commit]);

  const removeHidden = useCallback(() => change(removeHiddenCharts(stateRef.current.workspace, context().visibleIds)), [change, context]);

  const clearNotice = useCallback(() => setNotice(""), []);

  const visible = useMemo(() => visibleChartIds(state.workspace, input.channelKeys), [state.workspace, input.channelKeys]);
  const hidden = useMemo(() => hiddenCharts(state.workspace, visible), [state.workspace, visible]);

  return useMemo(() => ({
    workspace: state.workspace, visibleChartIds: visible, hiddenCharts: hidden, focus: state.focus,
    panelCollapsed: state.panelCollapsed, notice, undo: state.undo ? { message: state.undo.message } : undefined,
    addCheck, addChart, replaceCheck, replaceChart, removeChart, toggleCollapse, toggleFocus, exitFocus, canMove, moveChart,
    applyPreset, resetWorkspace, undoLast, setPanelShown, togglePanelCollapse, removeHidden, clearNotice,
  }), [state, visible, hidden, notice, addCheck, addChart, replaceCheck, replaceChart, removeChart, toggleCollapse, toggleFocus, exitFocus,
    canMove, moveChart, applyPreset, resetWorkspace, undoLast, setPanelShown, togglePanelCollapse, removeHidden, clearNotice]);
}
