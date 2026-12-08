import React, { useCallback, useState } from "react";
import type { PanelStatus } from "../../ui";
import { analyseIds } from "../../../analysis/useAnalyseView";
import type { ChartModel, FinderMode } from "../../../analysis/useAnalyseView";
import type { ChannelCatalogue } from "../../../analysis/channelCatalogue";
import type { ChannelInfo } from "../../../analysis/channelInfo";
import { deltaCopy } from "../../../analysis/deltaEligibility";
import type { DeltaEligibility } from "../../../analysis/deltaEligibility";
import { finderCopy } from "../../../analysis/finderCopy";
import { panelCopy } from "../../../analysis/panelCopy";
import type { SeriesCache } from "../../../analysis/seriesCache";
import type { WorkspaceCheck } from "../../../analysis/workspaceModel";
import { ChannelFinder } from "../ChannelFinder";
import { DataPanelBox } from "../DataPanelBox";
import { LineChartPanel } from "./LineChartPanel";
import type { PlotContext } from "./LineChartPanel.types";
import styles from "./LineChartPanel.module.scss";

export interface PanelFrameProps {
  phone: boolean;
  focused: boolean;
  status: PanelStatus;
  statusText?: string;
  onToggleCollapse(): void;
  onToggleFocus(): void;
  onRemove(): void;
}

export interface ChannelChartProps extends PanelFrameProps {
  chart: ChartModel;
  series: SeriesCache;
  plot: PlotContext;
  catalogue: ChannelCatalogue;
  check(mode: FinderMode, parameter: string): WorkspaceCheck;
  pick(mode: FinderMode, parameter: string): boolean;
  onMove(direction: -1 | 1): void;
}

function Reasons({ headline, lines }: { headline?: string; lines: string[] }) {
  if (!headline && !lines.length) return null;
  return <div className={styles.reasons}>
    {headline && <p className={styles.reasonHeadline}>{headline}</p>}
    {lines.length > 0 && <ul className={styles.reasonList}>{lines.map(line => <li key={line}>{line}</li>)}</ul>}
  </div>;
}

export function ChannelChart(props: ChannelChartProps) {
  const { chart, series, plot, catalogue, check, pick, phone, focused, status, statusText } = props;
  const mode: FinderMode = { kind: "replace", chartId: chart.id };
  const [replacing, setReplacing] = useState(false);
  const load = useCallback(() => series.channel(chart.channel), [series, chart.channel]);
  const label = <>
    {chart.title}
    <svg className={styles.chevron} viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4" /></svg>
  </>;
  const title = <ChannelFinder mode={mode} title={finderCopy.replaceTitle(chart.title)} catalogue={catalogue} phone={phone}
    check={parameter => check(mode, parameter)} onPick={parameter => pick(mode, parameter)} current={chart.channel}
    open={replacing} onOpenChange={setReplacing}
    trigger={{ id: analyseIds.chartTitle(chart.id), label, ariaLabel: panelCopy.replace(chart.title), variant: "quiet",
      className: styles.titleButton }} />;
  const drawable = !chart.reasons?.headline;
  return <div className={styles.panelSlot} data-chart={chart.channel}>
    <DataPanelBox title={title} titleText={chart.title} collapsed={chart.collapsed} focused={focused} compact={phone}
      status={status} statusText={statusText}
      move={{ id: chart.id, canUp: chart.canUp, canDown: chart.canDown, onMove: props.onMove }} onReplace={() => setReplacing(true)}
      onToggleCollapse={props.onToggleCollapse} onToggleFocus={props.onToggleFocus} onRemove={props.onRemove}>
      {drawable && <LineChartPanel {...plot} load={load} info={chart.info} title={chart.title} size={focused ? "focus" : "normal"}
        onFocusToggle={props.onToggleFocus} />}
      <Reasons headline={chart.reasons?.headline} lines={chart.reasons?.lines ?? []} />
    </DataPanelBox>
  </div>;
}

export interface DeltaChartProps extends PanelFrameProps {
  collapsed: boolean;
  delta: DeltaEligibility;
  series: SeriesCache;
  plot: PlotContext;
  notes: string[];
  iracing: boolean;
}

const deltaInfo: ChannelInfo = { label: "Delta", unit: "s", unitDeclared: true };

export function DeltaChart(props: DeltaChartProps) {
  const { delta, series, plot, notes, iracing, phone, focused, collapsed, status, statusText } = props;
  const load = useCallback(() => series.delta(plot.referenceId), [series, plot.referenceId]);
  const missing = delta.laps.filter(lap => lap.status === "no-overlap" || lap.status === "no-lap-fields").map(lap => lap.text);
  const title = <span id={analyseIds.panelTitle("delta")} tabIndex={-1} className={styles.panelTitle}>{deltaCopy.title}</span>;
  const subtitle = <>
    <p>{deltaCopy.subtitle}</p>
    {delta.coverage && <p>{delta.coverage.text}</p>}
    {plot.axis === "time" && <p>{deltaCopy.timeAxis}</p>}
    {iracing && <p>{deltaCopy.iracing}</p>}
    {notes.map(note => <p key={note}>{note}</p>)}
  </>;
  return <div className={styles.panelSlot} data-chart="delta">
    <DataPanelBox title={title} titleText={deltaCopy.title} subtitle={subtitle} collapsed={collapsed} focused={focused} compact={phone}
      status={status} statusText={statusText}
      onToggleCollapse={props.onToggleCollapse} onToggleFocus={props.onToggleFocus} onRemove={props.onRemove}>
      <LineChartPanel {...plot} load={load} info={deltaInfo} title={deltaCopy.title} size={focused ? "focus" : "delta"} zeroLine
        onFocusToggle={props.onToggleFocus} />
      <Reasons lines={missing} />
    </DataPanelBox>
  </div>;
}
