import React, { KeyboardEvent, useMemo } from "react";
import { Link } from "react-router-dom";
import { routePath } from "../../app/routes";
import { Button, Drawer, EmptyState, Notice, Sheet, hasEscapeLayer, uiCopy } from "../ui";
import { analyseCopy, headerMeta, sentence } from "../../analysis/analyseModel";
import type { HeaderMeta } from "../../analysis/analyseModel";
import { channelDetails, channelTitle } from "../../analysis/channelInfo";
import { lapListCopy } from "../../analysis/lapList";
import { lapState, referenceNotes } from "../../analysis/lapStates";
import type { AnalyseView, ChartModel } from "../../analysis/useAnalyseView";
import { useAnalyseView } from "../../analysis/useAnalyseView";
import { deltaFocus, mapFocus } from "../../analysis/useAnalysisWorkspace";
import { workspaceCopy } from "../../analysis/workspaceModel";
import { axisDomain } from "../../analysis/axisTicks";
import { useStore } from "../../modules/context";
import type { OpenSlotState } from "../../workspace/openSlot";
import { AnalyseBanners } from "./AnalyseBanners";
import { AnalyseEmpty } from "./AnalyseEmpty";
import { AnalyseHeader } from "./AnalyseHeader";
import { AnalyseToolbar } from "./AnalyseToolbar";
import { LapChipBar } from "./LapChips";
import { ChannelChart, DeltaChart } from "./LineChartPanel";
import type { PlotContext } from "./LineChartPanel/LineChartPanel.types";
import { MapPanel } from "./MapPanel";
import { SessionPanel } from "./SessionPanel";
import { ValuesAtCursor, deltaColumn } from "./ValuesAtCursor";
import type { ValueColumn } from "./ValuesAtCursor";
import styles from "./Canvas.module.scss";

function LapsPanel({ view, showHeading, onHide }: { view: AnalyseView; showHeading: boolean; onHide?(): void }) {
  const { store } = useStore();
  const { data, actions } = view;
  return <SessionPanel laps={data.session?.localLaps ?? []} names={data.names} sessionId={data.sessionId} selected={store.selectedLaps}
    selectedLaps={data.selectedLaps} referenceId={data.referenceId} styles={data.styles} lapContext={data.lapContext}
    onToggle={actions.toggleLap} onReference={actions.setReference} onColour={actions.setColour} onHide={onHide} showHeading={showHeading} />;
}

function StatusLine({ view }: { view: AnalyseView }) {
  const { status, workspace, actions } = view;
  return <div className={styles.status}>
    <p role="status" className={styles.statusText} data-analyse-status="">{status.text}</p>
    {status.undo && workspace.undo && <Button variant="quiet" onClick={actions.undo}>{analyseCopy.undo}</Button>}
  </div>;
}

function HiddenCharts({ view }: { view: AnalyseView }) {
  const { workspace, data, actions, hiddenListOpen, setHiddenListOpen } = view;
  const hidden = workspace.hiddenCharts;
  if (!hidden.length || data.pending || !data.laps.length) return null;
  return <div className={styles.hidden}>
    <p className={styles.hiddenText}>{workspaceCopy.hidden(hidden.length)}</p>
    <Button variant="quiet" aria-expanded={hiddenListOpen} onClick={() => setHiddenListOpen(!hiddenListOpen)}>
      {hiddenListOpen ? analyseCopy.hiddenHide : analyseCopy.hiddenShow}</Button>
    <Button variant="quiet" onClick={actions.removeHidden}>{analyseCopy.hiddenRemove}</Button>
    {hiddenListOpen && <ul className={styles.hiddenList}>{hidden.map(chart =>
      <li key={chart.id}>{channelTitle(channelDetails(chart.parameter, data.simulator))}</li>)}</ul>}
  </div>;
}

function NoCharts({ view }: { view: AnalyseView }) {
  const { data, workspace, actions } = view;
  const quick = data.catalogue.recommended.filter(item => workspace.addCheck(item.key).ok);
  return <EmptyState title={workspace.workspace.charts.length ? analyseCopy.allHidden : analyseCopy.noCharts}
    action={quick.length > 0 && <div className={styles.quick}>{quick.map(item =>
      <Button key={item.key} variant="secondary" onClick={() => actions.pickChannel({ kind: "add" }, item.key)}>{item.title}</Button>)}</div>}>
    <p>{analyseCopy.noChartsDetail}</p>
  </EmptyState>;
}

function usePlotContext(view: AnalyseView): PlotContext {
  const { data, cursorMode, actions, say } = view;
  return useMemo(() => ({
    styles: data.styles, names: data.names, referenceId: data.referenceId, axis: data.axis, extent: data.extent, range: data.domain, cursorMode,
    onRange: actions.setRange, onMessage: say,
  }), [data.styles, data.names, data.referenceId, data.axis, data.extent, data.domain, cursorMode, actions.setRange, say]);
}

function Panels({ view }: { view: AnalyseView }) {
  const { data, workspace, actions, layout, panels } = view;
  const plot = usePlotContext(view);
  const status = data.pending ? "updating" : "ready";
  const reference = data.selectedLaps.find(lap => lap.lapId === data.referenceId);
  const notes = reference ? referenceNotes(lapState(reference, data.lapContext), data.simulator) : [];
  const frame = (key: string) => ({
    phone: layout.isPhone, focused: workspace.focus === key, status, onToggleFocus: () => actions.toggleFocus(key),
  } as const);
  return <div className={styles.panels} data-focused={view.focusActive || undefined}>
    {panels.map(panel => {
      if (panel.kind === "chart") return <ChannelChart key={panel.chart.id} chart={panel.chart} series={data.series} plot={plot}
        catalogue={data.catalogue} check={actions.finderCheck} pick={actions.pickChannel} {...frame(panel.chart.id)}
        onToggleCollapse={() => workspace.toggleCollapse(panel.chart.id)} onRemove={() => actions.removeChart(panel.chart.id)}
        onMove={direction => actions.moveChart(panel.chart.id, direction)} />;
      if (panel.kind === "delta") return <DeltaChart key="delta" delta={data.delta} series={data.series} plot={plot} notes={notes}
        iracing={data.simulator === "iracing"} collapsed={workspace.panelCollapsed.delta} {...frame(deltaFocus)}
        onToggleCollapse={() => workspace.togglePanelCollapse("delta")} onRemove={() => actions.removePanel("delta")} />;
      return <MapPanel key={`map-${data.sessionId}`} tracks={data.tracks} names={data.names} map={data.map} styles={data.styles}
        referenceId={data.referenceId} range={data.domain} domain={axisDomain(data.extent, data.domain)} axis={data.axis}
        collapsed={workspace.panelCollapsed.map} {...frame(mapFocus)}
        onToggleCollapse={() => workspace.togglePanelCollapse("map")} onRemove={() => actions.removePanel("map")} />;
    })}
  </div>;
}

function valueColumns(view: AnalyseView): ValueColumn[] {
  const charts = view.panels.flatMap(panel => panel.kind === "chart" && !panel.chart.reasons?.headline && !panel.chart.collapsed ? [panel.chart] : []);
  const columns = charts.map((chart: ChartModel) => ({ key: chart.id, title: chart.title, info: chart.info,
    load: () => view.data.series.channel(chart.channel) }));
  const delta = view.panels.some(panel => panel.kind === "delta") && !view.workspace.panelCollapsed.delta;
  return delta ? [...columns, deltaColumn(view.data.series, view.data.referenceId)] : columns;
}

function Workbench({ view }: { view: AnalyseView }) {
  const { data, layout, laps, actions } = view;
  const chooseLap = () => {
    if (layout.isDesktop) actions.showLaps(); else laps.setOpen(true);
  };
  if (data.readPhase === "error") {
    return <Notice tone="error" live="alert" title={sentence(data.readError)}
      actions={<Link className={styles.actionLink} to={routePath({ name: "sessions" })}>{analyseCopy.goToSessions}</Link>} />;
  }
  if (!data.selectedLaps.length) {
    return <EmptyState title={analyseCopy.noLap} action={<Button variant="secondary" onClick={chooseLap}>{analyseCopy.chooseLap}</Button>} />;
  }
  if (data.firstRead) return <EmptyState status="loading" title={analyseCopy.readingLaps}><p>{data.readProgress}</p></EmptyState>;
  return <>
    <HiddenCharts view={view} />
    {!view.charts.length && <NoCharts view={view} />}
    <Panels view={view} />
    <ValuesAtCursor laps={data.laps.map(entry => entry.lap)} names={data.names} columns={valueColumns(view)} referenceId={data.referenceId} axis={data.axis}
      domain={axisDomain(data.extent, data.domain)} />
  </>;
}

function LapsLayer({ view }: { view: AnalyseView }) {
  const { layout, laps } = view;
  if (layout.isDesktop) return null;
  const close = () => laps.setOpen(false);
  const panel = <LapsPanel view={view} showHeading={false} />;
  return layout.isPhone
    ? <Sheet open={laps.open} onClose={close} title={lapListCopy.title} variant="full">{panel}</Sheet>
    : <Drawer open={laps.open} onClose={close} title={lapListCopy.title} side="left">{panel}</Drawer>;
}

function useFocusEscape(view: AnalyseView) {
  return (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented || !view.focusActive || hasEscapeLayer()) return;
    event.preventDefault();
    view.workspace.exitFocus();
  };
}

function AnalyseWorkspace({ view }: { view: AnalyseView }) {
  const { data, workspace, layout, laps, actions } = view;
  const desktopLaps = layout.isDesktop && laps.shown;
  return <>
    <AnalyseBanners say={view.say} />
    {workspace.notice && <Notice tone="info" title={workspace.notice}
      actions={<Button variant="quiet" onClick={workspace.clearNotice}>{uiCopy.close}</Button>} />}
    <div className={styles.body} data-laps={desktopLaps ? "shown" : undefined}>
      {desktopLaps && <aside className={styles.laps} aria-label={lapListCopy.title}>
        <LapsPanel view={view} showHeading onHide={actions.hideLaps} />
      </aside>}
      <div className={styles.workbench}>
        {!desktopLaps && <LapChipBar laps={data.selectedLaps} names={data.names} styles={data.styles} referenceId={data.referenceId} lapContext={data.lapContext}
          onRemove={actions.toggleLap} label={layout.isDesktop ? lapListCopy.show : undefined}
          onOpen={() => layout.isDesktop ? actions.showLaps() : laps.setOpen(true)} />}
        {data.readPhase !== "error" && <AnalyseToolbar view={view} />}
        <StatusLine view={view} />
        <Workbench view={view} />
      </div>
    </div>
    <LapsLayer view={view} />
  </>;
}

function workspaceMeta({ slot, entry, session }: AnalyseView["data"]): HeaderMeta | undefined {
  if (slot.status !== "open" || !entry || !session) return undefined;
  return headerMeta(entry, {
    name: session.name, trackName: session.trackName, simulator: session.simulator, rowCount: session.rowCount,
    lapSegments: session.localLaps?.length, uniqueSessionId: session.uniqueSessionId,
  });
}

function emptyState(slot: OpenSlotState): OpenSlotState {
  return slot.status === "open" ? { status: "opening", id: "" } : slot;
}

export function Canvas() {
  const view = useAnalyseView();
  const meta = workspaceMeta(view.data);
  const onKeyDown = useFocusEscape(view);
  return <div className={meta ? styles.analyse : styles.emptyRoute} onKeyDown={meta ? onKeyDown : undefined}>
    <AnalyseHeader meta={meta} phone={view.layout.isPhone} say={view.say} />
    {meta ? <AnalyseWorkspace view={view} /> : <AnalyseEmpty state={emptyState(view.data.slot)} />}
  </div>;
}
