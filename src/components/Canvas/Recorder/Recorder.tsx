import React, { ChangeEvent, RefObject, useId, useLayoutEffect, useRef, useState } from "react";
import { useElementSize } from "../../../analysis/useElementSize";
import { desktopQuery, phoneQuery, useMediaQuery } from "../../../app/useMediaQuery";
import { ReplaceConfirm } from "../../../workspace/ReplaceConfirm";
import { Button, Notice, Select, ToggleButton } from "../../ui";
import { CaptureBar, PrimaryAction } from "./CaptureBar";
import { DriverCards } from "./DriverCards";
import { DriverTable } from "./DriverTable";
import { FocusedDriver } from "./FocusedDriver";
import { LiveDashboard } from "./LiveDashboard";
import { DashboardPanel } from "./DashboardPanel";
import { columnNotes } from "./monitorView";
import { ReceiverChecks } from "./ReceiverChecks";
import { ResultCard } from "./ResultCard";
import { SourceSetup } from "./SourceSetup";
import { TimingDetails } from "./TimingDetails";
import { liveViewCopy, useLiveView } from "./useLiveView";
import type { DriversModel, LiveViewModel } from "./useLiveView";
import styles from "./Recorder.module.scss";

interface LiveLayout { phone: boolean; desktop: boolean; monitoring: boolean }

function useLiveLayout(model: LiveViewModel): LiveLayout {
  const phone = useMediaQuery(phoneQuery);
  const desktop = useMediaQuery(desktopQuery);
  return { phone, desktop, monitoring: model.captureBar.primary.kind === "stop" };
}

function useWideColumns(ref: RefObject<HTMLDivElement>, measured: boolean): boolean {
  const { width } = useElementSize(ref);
  const [need, setNeed] = useState(0);
  const wide = !measured || width >= need;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Check for column overflow after each render.
  useLayoutEffect(() => {
    const element = ref.current;
    const area = element?.firstElementChild;
    if (!measured || !wide || !element || !(area instanceof HTMLElement)) return;
    const overflow = area.scrollWidth - area.clientWidth;
    if (overflow > 1) setNeed(element.clientWidth + overflow);
  });
  return wide;
}

function sortChange(drivers: DriversModel) {
  return (event: ChangeEvent<HTMLSelectElement>) => {
    const option = drivers.sortOptions.find(item => item.value === event.target.value);
    if (option) drivers.setSort(option.value);
  };
}

function DriversToolbar({ model, phone }: { model: LiveViewModel; phone: boolean }) {
  const { drivers, preview } = model;
  const table = drivers.area.kind === "table";
  if (!table && !preview.shown) return null;
  return <div className={styles.toolbar}>
    {table && <Select label={liveViewCopy.sort} value={drivers.sort} options={drivers.sortOptions} onChange={sortChange(drivers)}
      className={styles.sort} />}
    {table && drivers.freeze.available && <ToggleButton pressed={drivers.freeze.frozen} onPressedChange={drivers.freeze.toggle}>
      {liveViewCopy.freeze}
    </ToggleButton>}
    {table && phone && <ToggleButton pressed={drivers.tableView} onPressedChange={drivers.setTableView}>{liveViewCopy.tableView}</ToggleButton>}
    {preview.shown && <div className={styles.preview}>
      <Button variant="secondary" disabledReason={preview.disabledReason} onClick={preview.request}>{preview.label}</Button>
    </div>}
  </div>;
}

function DriverList({ model, layout }: { model: LiveViewModel; layout: LiveLayout }) {
  const { drivers } = model;
  const ref = useRef<HTMLDivElement>(null);
  const cards = layout.phone && !drivers.tableView;
  const full = layout.phone && drivers.tableView;
  const wide = useWideColumns(ref, !cards && !full);
  const columns = wide ? drivers.columns : drivers.columns.filter(column => !column.wide);
  return <div ref={ref} className={styles.listArea}>
    {cards
      ? <DriverCards rows={drivers.rows} selectedId={drivers.selectedId} select={drivers.select} caption={drivers.area.label} />
      : <DriverTable rows={drivers.rows} columns={columns} selectedId={drivers.selectedId} select={drivers.select}
        caption={drivers.area.label} full={full} />}
  </div>;
}

function DriversSection({ model, layout }: { model: LiveViewModel; layout: LiveLayout }) {
  const headingId = useId();
  const { drivers, preview, replace, focused } = model;
  const table = drivers.area.kind === "table";
  const notes = table ? columnNotes(drivers.columns, drivers.notes) : [];
  return <section className={styles.drivers} aria-labelledby={headingId}>
    <div className={styles.driversHeader}>
      <h2 id={headingId} className={styles.sectionHeading}>
        {table ? liveViewCopy.driversCount(drivers.rows.length) : liveViewCopy.drivers}
      </h2>
      <DriversToolbar model={model} phone={layout.phone} />
    </div>
    {replace?.intent === "open-preview" && <ReplaceConfirm intent={replace.intent} onConfirm={replace.onConfirm} onCancel={replace.onCancel} />}
    {preview.error && <Notice tone="error" live="alert">{preview.error}</Notice>}
    {notes.length > 0 && <ul className={styles.notes}>{notes.map(note => <li key={note}>{note}</li>)}</ul>}
    {drivers.freeze.text && <Notice tone="info"
      actions={<Button variant="secondary" onClick={drivers.freeze.resume}>{liveViewCopy.resume}</Button>}>
      {drivers.freeze.text}
    </Notice>}
    {table
      ? <div className={styles.monitor} data-focused={focused ? true : undefined}>
        {focused && <div className={styles.focusArea}>
          <FocusedDriver view={focused} trace={model.trace} traceCollapsed={layout.phone} />
        </div>}
        <DriverList model={model} layout={layout} />
      </div>
      : <p className={styles.message}>{drivers.area.message}</p>}
  </section>;
}

function IdleLayout({ model, layout }: { model: LiveViewModel; layout: LiveLayout }) {
  return <>
    <div className={styles.stages}>
      <div className={styles.stage}>
        <SourceSetup model={model.setup} summary={model.captureBar.summary.join(" - ")} collapsed={layout.phone} />
      </div>
      <div className={styles.stage}><ReceiverChecks model={model.checks} compact={false} /></div>
    </div>
    {layout.phone && <div className={styles.record}><PrimaryAction model={model.captureBar} className={styles.recordAction} /></div>}
  </>;
}

function MonitorLayout({ model, layout }: { model: LiveViewModel; layout: LiveLayout }) {
  return <>
    <div className={styles.stage}><ReceiverChecks model={model.checks} compact listOpen={layout.desktop && model.checks.needsAttention} /></div>
    <div className={styles.stage}>
      <SourceSetup model={model.setup} summary={model.captureBar.summary.join(" - ")} collapsed={false} />
    </div>
  </>;
}

export function Recorder() {
  const model = useLiveView();
  const layout = useLiveLayout(model);
  return <div className={styles.live} data-live-state={model.stateId}>
    <h1 className={styles.heading} data-route-heading tabIndex={-1}>{model.heading}</h1>
    <CaptureBar model={model.captureBar} stateId={model.stateId} phone={layout.phone} monitoring={layout.monitoring} />
    {model.result && <ResultCard model={model.result} replace={model.replace} />}
    {layout.monitoring ? <MonitorLayout model={model} layout={layout} /> : <IdleLayout model={model} layout={layout} />}
    <LiveDashboard renderWidget={(widget, onChange, editing) =>
      <DashboardPanel widget={widget} model={model} onChange={onChange} editing={editing} />} />
    <DriversSection model={model} layout={layout} />
    <TimingDetails groups={model.timing} />
  </div>;
}
