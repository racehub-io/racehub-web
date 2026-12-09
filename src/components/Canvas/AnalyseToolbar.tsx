import React, { useId } from "react";
import { openHelp } from "../../app/help";
import { Button, Segmented, ToggleButton } from "../ui";
import type { SegmentedOption } from "../ui";
import type { AnalysisAxis } from "./LineChartPanel/analysis";
import { analyseCopy, rangeUnavailableText } from "../../analysis/analyseModel";
import { axisCopy, axisDetails } from "../../analysis/channelInfo";
import { deltaCopy } from "../../analysis/deltaEligibility";
import { finderCopy } from "../../analysis/finderCopy";
import { mapCopy } from "../../analysis/mapEligibility";
import { rangeChipText } from "../../analysis/rangeClamp";
import { analyseIds } from "../../analysis/useAnalyseView";
import type { AnalyseView } from "../../analysis/useAnalyseView";
import { viewMenuCopy } from "../../analysis/viewMenuCopy";
import { ChannelFinder } from "./ChannelFinder";
import { RangeChip } from "./RangeChip";
import { ViewMenu, ViewSheet } from "./ViewMenu";
import styles from "./AnalyseToolbar.module.scss";

export const toolbarCopy = {
  axis: "X axis",
  delta: "Delta to reference",
  help: "Help: data and units",
} as const;

const axisOptions: SegmentedOption<AnalysisAxis>[] = (["distance", "time"] as const).map(axis => ({ value: axis, label: axisDetails(axis).title }));

function HelpLink() {
  return <Button variant="quiet" className={styles.help} aria-label={toolbarCopy.help} onClick={() => openHelp("data-units")}>(?)</Button>;
}

function CursorModeToggle({ view }: { view: AnalyseView }) {
  return <div className={styles.group}>
    <ToggleButton pressed={view.cursorMode} onPressedChange={view.setCursorMode}>{analyseCopy.cursorMode}</ToggleButton>
    <p className={styles.hint}>{analyseCopy.cursorModeHint}</p>
  </div>;
}

function Controls({ view, inline, reason }: { view: AnalyseView; inline: boolean; reason?: { id: string; text?: string } }) {
  const { data, workspace, actions, say, layout } = view;
  return <>
    <div className={styles.group}>
      <Segmented label={toolbarCopy.axis} options={axisOptions} value={data.axis} onChange={actions.setAxis} />
      {data.axis === "time" && <p className={styles.hint}>{axisCopy.timeHelp}</p>}
    </div>
    <RangeChip range={data.domain} axis={data.axis} extent={data.extent} inline={inline} lapCount={data.laps.length}
      reading={data.firstRead} reasonId={reason?.text && reason.id} onRange={actions.setRange} onMessage={say} />
    <div className={styles.status}>
      {reason?.text && <p id={reason.id} className={styles.reason}>{reason.text}</p>}
      <div className={styles.group}>
        {data.delta.eligible
          ? <ToggleButton pressed={workspace.workspace.showDelta} onPressedChange={on => actions.setPanelShown("delta", on)}>{toolbarCopy.delta}</ToggleButton>
          : <p className={styles.reason}>{data.delta.reason ?? deltaCopy.needsShared} <HelpLink /></p>}
      </div>
      <div className={styles.group}>
        {data.map.eligible
          ? <ToggleButton pressed={workspace.workspace.showMap} onPressedChange={on => actions.setPanelShown("map", on)}>{mapCopy.title}</ToggleButton>
          : <p className={styles.reason}>{data.map.reason}</p>}
      </div>
    </div>
    {layout.coarse && !layout.isPhone && <CursorModeToggle view={view} />}
  </>;
}

export function AnalyseToolbar({ view }: { view: AnalyseView }) {
  const { data, actions, layout } = view;
  const reason = { id: useId(), text: rangeUnavailableText(data.extent, data.laps.length, data.axis, data.firstRead) };
  const viewReason = data.laps.length ? undefined : data.firstRead ? analyseCopy.readingLaps : viewMenuCopy.noLaps;
  const viewProps = {
    simulator: data.simulator, disabledReason: viewReason, describedBy: viewReason && viewReason === reason.text ? reason.id : undefined,
    onPreset: actions.applyPreset, onReset: actions.resetWorkspace,
  };
  const add = <ChannelFinder mode={{ kind: "add" }} title={finderCopy.addTitle} catalogue={data.catalogue} phone={layout.isPhone}
    check={parameter => actions.finderCheck({ kind: "add" }, parameter)} onPick={parameter => actions.pickChannel({ kind: "add" }, parameter)}
    align="end" trigger={{ id: analyseIds.addChart, label: layout.isPhone ? analyseCopy.addChartShort : analyseCopy.addChart, variant: "primary" }} />;
  if (layout.isPhone) {
    return <>
      <div className={styles.toolbar} data-compact="">
        <ViewSheet props={viewProps}><div className={styles.sheetControls}><Controls view={view} inline /></div></ViewSheet>
        <span className={styles.summary}>{`${axisDetails(data.axis).title} - ${rangeChipText(data.domain, data.axis)}`}</span>
        {add}
      </div>
      {layout.coarse && <CursorModeToggle view={view} />}
    </>;
  }
  return <div className={styles.toolbar}>
    <Controls view={view} inline={false} reason={reason} />
    <div className={styles.end}>
      <ViewMenu {...viewProps} />
      {add}
    </div>
  </div>;
}
