import React, { useRef } from "react";
import { channelDetails, formatChannelValue } from "../../../analysis/channelInfo";
import { linearScale } from "../../../analysis/chartGeometry";
import { lapTimeText } from "../../../analysis/lapStates";
import { useElementSize } from "../../../analysis/useElementSize";
import { seriesDash, seriesPalette } from "../../../styles/series";
import { Button, Select } from "../../ui";
import { dashboardChannels } from "./monitor";
import type { DashboardChannel, Measurement, MonitorDriver } from "./monitor";
import { staleAfterMs, traceGapMs } from "./monitorView";
import type { DashboardWidget, WidgetEdit } from "./liveDashboardLayout";
import type { LiveViewModel } from "./useLiveView";
import styles from "./DashboardPanel.module.scss";

type Metric = [string, DashboardChannel];
type Driver = { id: string; label: string; data: MonitorDriver };
type Point = { at: number; time: number; value: number; x: number };

const wheels = [["Front left", "FL"], ["Front right", "FR"], ["Rear left", "RL"], ["Rear right", "RR"]] as const;
const damage: Metric[] = [
  ["Front left wing", "front_left_wing_damage"], ["Front right wing", "front_right_wing_damage"],
  ["Rear wing", "rear_wing_damage"], ["Floor", "floor_damage"], ["Diffuser", "diffuser_damage"],
  ["Sidepods", "sidepod_damage"], ["Gearbox", "gear_box_damage"], ["Engine", "engine_damage"],
  ...wheels.map(([label, side]): Metric => [label + " tyre", `tyre_damage_${side}`]),
];
const tyreTemperature: Metric[] = wheels.flatMap(([label, side]): Metric[] => [
  [label + " surface", `tyre_surface_temperature_${side}`], [label + " inner", `tyre_inner_temperature_${side}`],
]);
const tyreWear: Metric[] = [
  ...wheels.map(([label, side]): Metric => [label, `tyre_wear_${side}`]),
  ["Tyre age", "tyre_age"], ["Pit status", "pit_status"],
];
const weather: Metric[] = [["Conditions", "weather"], ["Air", "air_temperature"], ["Track", "track_temperature"]];
const conditions = ["Clear", "Light cloud", "Overcast", "Light rain", "Heavy rain", "Storm"];
const pitStates = ["On track", "Pitting", "In pit area"];

function read(driver: MonitorDriver | undefined, channel: DashboardChannel): Measurement | undefined {
  return driver?.dashboardValues?.[channel];
}

function conditionsValue(states: string[], value: number) {
  return states[value] ?? "Unknown";
}

function measurementText(value: number, channel: DashboardChannel, simulator: string) {
  if (channel === "weather") return conditionsValue(conditions, value);
  if (channel === "pit_status" && simulator === "f1") return conditionsValue(pitStates, value);
  if (channel === "track_length" || channel === "lap_distance") return formatChannelValue(value, channelDetails(channel));
  if (channel.endsWith("_damage") && simulator === "f1") return formatChannelValue(value, { label: "", unit: "%", unitDeclared: true });
  return formatChannelValue(value, channelDetails(channel.toLowerCase(), simulator));
}

function Reading({ driver, channel, model }: { driver?: MonitorDriver; channel: DashboardChannel; model: LiveViewModel }) {
  const measurement = read(driver, channel);
  if (!measurement) return <span className={styles.muted}>Not received</span>;
  return <>
    <span>{measurementText(measurement.value, channel, model.dashboardSimulator)}</span>
    {model.dashboardNow - measurement.receivedAt > staleAfterMs && <span className={styles.muted}> (old)</span>}
  </>;
}

function Measurements({ items, driver, model }: { items: readonly Metric[]; driver?: MonitorDriver; model: LiveViewModel }) {
  return <dl className={styles.readings}>
    {items.map(([label, channel]) => <div key={channel}>
      <dt>{label}</dt><dd><Reading driver={driver} channel={channel} model={model} /></dd>
    </div>)}
  </dl>;
}

function trackPosition(distance: number, length: number) {
  return 2 * Math.PI * ((distance % length + length) % length) / length;
}

function CircularTrack({ drivers, now }: { drivers: readonly Driver[]; now: number }) {
  const points = drivers.flatMap(driver => {
    const length = read(driver.data, "track_length")?.value;
    const distance = read(driver.data, "lap_distance");
    if (!length || length <= 0 || !distance) return [];
    return [{ driver, angle: trackPosition(distance.value, length), old: now - distance.receivedAt > staleAfterMs }];
  });
  if (!points.length) return <p className={styles.muted}>Waiting for track length and lap distance.</p>;
  return <svg className={styles.track} viewBox="0 0 120 120" role="img" aria-label="Track positions by lap distance">
    <circle cx="60" cy="60" r="48" className={styles.axis} />
    <line x1="60" y1="6" x2="60" y2="19" className={styles.startLine} />
    {points.map(({ driver, angle, old }) => <circle key={driver.id} cx={60 + 48 * Math.sin(angle)} cy={60 - 48 * Math.cos(angle)}
      r={driver.data.player ? 5 : 3.5} className={styles.marker} data-player={driver.data.player} data-old={old}>
      <title>{driver.label}{old ? " (old)" : ""}</title>
    </circle>)}
  </svg>;
}

function traceSegments(points: readonly Point[]) {
  const segments: Point[][] = [];
  for (const point of points) {
    const segment = segments.at(-1);
    const previous = segment?.at(-1);
    if (!segment || !previous || point.at - previous.at > traceGapMs ||
      (point.time - previous.time) * 1000 > traceGapMs || point.x < previous.x) segments.push([point]);
    else segment.push(point);
  }
  return segments;
}

function axisPoints(driver: MonitorDriver, channel: DashboardChannel, start: number, end: number, distance: boolean): Point[] {
  const measurements = driver.dashboardHistory?.[channel] ?? [];
  const distances = driver.dashboardHistory?.lap_distance ?? [];
  return measurements.flatMap(point => {
    if (point.at < start || point.at > end) return [];
    if (!distance) return [{ ...point, x: point.at }];
    const position = channel === "lap_distance" ? point :
      distances.findLast(value => value.time <= point.time && point.time - value.time <= 0.25);
    return position ? [{ ...point, x: position.value }] : [];
  });
}

function chartDash(index: number): string {
  return seriesDash[Math.floor(index / seriesPalette.length) % seriesDash.length];
}

function LineChart({ drivers, channel, model, distance }: {
  drivers: readonly Driver[]; channel: DashboardChannel; model: LiveViewModel; distance: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const width = Math.max(useElementSize(frame).width || 320, 160);
  const end = model.dashboardNow;
  const start = end - 60_000;
  const info = channelDetails(channel.toLowerCase(), model.dashboardSimulator);
  const series = drivers.map(driver => ({
    driver,
    points: axisPoints(driver.data, channel, start, end, distance),
  })).filter(line => line.points.length);
  const values = series.flatMap(line => line.points.map(point => point.value));
  if (!values.length) return <div ref={frame} className={styles.chartFrame}><p className={styles.muted}>{distance
    ? "Waiting for measurements with lap distance." : `Waiting for ${info.label.toLowerCase()}.`}</p></div>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = max === min ? Math.max(1, Math.abs(max) / 20) : 0;
  const positions = distance ? series.flatMap(line => line.points.map(point => point.x)) : [start, end];
  const left = Math.min(...positions);
  const right = Math.max(...positions);
  const ticks = [min - pad, max + pad].map(value => ({ value, label: formatChannelValue(value, info) }));
  const plotLeft = Math.min(Math.floor(width / 2), Math.max(...ticks.map(tick => tick.label.length)) * 7 + 8);
  const plotRight = width - 8;
  const x = linearScale(left === right ? [left - 1, right + 1] : [left, right], plotLeft, plotRight);
  const y = linearScale([min - pad, max + pad], 96, 10);
  return <div ref={frame} className={styles.chartFrame}>
    <svg className={styles.chart} viewBox={`0 0 ${width} 104`} role="img"
      aria-label={info.label + (distance ? " by lap distance" : " over the last 60 seconds")}>
      {ticks.map(tick => <g key={tick.value}>
        <line x1={plotLeft} x2={plotRight} y1={y(tick.value)} y2={y(tick.value)} className={styles.axis} />
        <text x={plotLeft - 4} y={y(tick.value)} textAnchor="end" dominantBaseline="middle" className={styles.tick}>{tick.label}</text>
      </g>)}
      {series.map(({ driver, points }, index) => <g key={driver.id} data-series={1 + index % seriesPalette.length} className={styles.line}>
        <title>{driver.label}</title>
        {traceSegments(points).map((segment, segmentIndex) => <polyline key={segmentIndex}
          strokeDasharray={chartDash(index)}
          points={segment.map(point => `${x(point.x)},${y(point.value)}`).join(" ")} fill="none" />)}
        {points.map((point, pointIndex) => <circle key={pointIndex} cx={x(point.x)} cy={y(point.value)} r="2" />)}
      </g>)}
    </svg>
    <div className={styles.traceAxis} style={{ paddingInlineStart: plotLeft, paddingInlineEnd: width - plotRight }}>{distance
      ? <><span>{Math.round(left)} m</span><span>{Math.round(right)} m</span></>
      : <><span>60 s ago</span><span>Now</span></>}</div>
    <ul className={styles.legend}>
      {series.map(({ driver, points }, index) => <li key={driver.id} data-series={1 + index % seriesPalette.length}>
        <svg className={styles.swatch} viewBox="0 0 24 8" aria-hidden="true">
          <line x1="0" x2="24" y1="4" y2="4" strokeDasharray={chartDash(index)} />
        </svg>
        {driver.label}: {measurementText(points[points.length - 1].value, channel, model.dashboardSimulator)}
      </li>)}
    </ul>
  </div>;
}

function LapChart({ driver }: { driver?: MonitorDriver }) {
  const laps = driver?.laps ?? [];
  if (!laps.length) return <p className={styles.muted}>Waiting for a recorded lap time.</p>;
  const best = Math.min(...laps.map(lap => lap.timeMs));
  return <table className={styles.laps}>
    <thead><tr><th scope="col">Lap</th><th scope="col">Time</th><th scope="col">Gap to best</th></tr></thead>
    <tbody>{[...laps].reverse().map(lap => <tr key={lap.number}>
      <th scope="row">{lap.number}</th><td>{lapTimeText(lap.timeMs)}</td>
      <td>{lap.timeMs === best ? "Best" : `+${((lap.timeMs - best) / 1000).toFixed(3)} s`}</td>
    </tr>)}</tbody>
  </table>;
}

function WidgetContent({ widget, model, drivers, driver, channel }: {
  widget: DashboardWidget; model: LiveViewModel; drivers: readonly Driver[]; driver?: MonitorDriver; channel: DashboardChannel;
}) {
  switch (widget.kind) {
    case "recorder": {
      const { bar, primary, onPrimary } = model.captureBar;
      return <div className={styles.settings}>
        <span>{bar.lead}</span>
        <Button disabledReason={primary.disabledReason} busy={primary.busy} onClick={onPrimary}
          aria-label={primary.label + " from dashboard"}>{primary.label}</Button>
      </div>;
    }
    case "value": {
      const info = channelDetails(channel.toLowerCase(), model.dashboardSimulator);
      const current = read(driver, channel);
      return <div className={styles.gauge}>
        <span>{info.label}</span>
        <strong><Reading driver={driver} channel={channel} model={model} /></strong>
        {current && info.percent && <meter min={0} max={1} value={current.value} aria-label={info.label} />}
      </div>;
    }
    case "line-chart": return <LineChart drivers={drivers} channel={channel} model={model} distance={widget.axis === "distance"} />;
    case "circular-map": return <CircularTrack drivers={drivers} now={model.dashboardNow} />;
    case "damage": return <Measurements items={damage} driver={driver} model={model} />;
    case "weather": return <Measurements items={weather} driver={driver} model={model} />;
    case "tyre-wear": return <Measurements items={tyreWear} driver={driver} model={model} />;
    case "tyre-temperature": return <Measurements items={tyreTemperature} driver={driver} model={model} />;
    case "lap-chart": return <LapChart driver={driver} />;
  }
}

const fangioChannels: Record<string, string> = {
  current_lap_num: "lap_number", current_lap_time_in_ms: "lap_time", last_lap_time_in_ms: "last_lap_time",
  current_lap_time: "lap_time", previous_lap_time: "last_lap_time",
  tyres_age_laps: "tyre_age", actual_tyre_compound: "tyre_compound",
};

function selectChannel(channel: string | undefined): DashboardChannel | undefined {
  if (!channel) return "speed";
  const normalized = channel.replace(/^m_/, "").replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
  const target = fangioChannels[normalized] ?? normalized.replace(/^tyres_/, "tyre_").replace(/^brakes_/, "brake_");
  return dashboardChannels.find(key => key.toLowerCase() === target);
}

export function DashboardPanel({ widget, model, editing, onChange }: {
  widget: DashboardWidget; model: LiveViewModel; editing: boolean; onChange: WidgetEdit;
}) {
  const drivers = model.drivers.rows.flatMap(row => {
    const data = model.dashboardMonitor.drivers.get(row.id);
    return data ? [{ id: row.id, label: row.label, data }] : [];
  });
  const selected = drivers.find(driver => driver.id === model.drivers.selectedId) ?? drivers.find(driver => driver.data.player) ?? drivers[0];
  const matchDriver = (id: string) => drivers.find(driver => driver.id === id || String(driver.data.carIndex) === id);
  const driver = widget.driverId ? matchDriver(widget.driverId) : selected;
  function picks(view: DashboardWidget): string[] {
    const id = view.driverId || selected?.id;
    return view.driverIds ?? (id ? [id] : []);
  }
  const plotted = picks(widget).flatMap(id => matchDriver(id) ?? []);
  const checkedDriver = (id: string, view: DashboardWidget) => picks(view).some(pick => matchDriver(pick)?.id === id);
  const channel = selectChannel(widget.channel);
  const showDriver = widget.kind !== "recorder" && widget.kind !== "circular-map";
  const showChannel = widget.kind === "value" || widget.kind === "line-chart";
  const channelOptions = dashboardChannels.map(key => ({
    value: key as string, label: channelDetails(key.toLowerCase(), model.dashboardSimulator).label,
  }));
  if (!channel) channelOptions.unshift({ value: "", label: "Saved channel unavailable" });
  const driverOptions = [{ value: "", label: "Selected driver" }, ...drivers.map(item => ({ value: item.id, label: item.label }))];
  const chosen = driver?.id ?? widget.driverId;
  if (widget.driverId && chosen && !driverOptions.some(option => option.value === chosen)) {
    driverOptions.push({ value: chosen, label: "Saved driver" });
  }
  return <>
    {editing && showDriver && <div className={styles.settings}>
      {widget.kind === "line-chart" && drivers.length ? <details>
        <summary>Drivers</summary>
        <fieldset aria-label="Chart drivers" className={styles.driverChoices}>
          {drivers.map(item => <label key={item.id}>
            <input type="checkbox" checked={checkedDriver(item.id, widget)} onChange={event => {
              const checked = event.target.checked;
              onChange(current => ({
                driverIds: [
                  ...drivers.filter(candidate => candidate.id === item.id ? checked : checkedDriver(candidate.id, current))
                    .map(candidate => candidate.id),
                  ...picks(current).filter(id => !matchDriver(id)),
                ],
              }));
            }} />
            {item.label}
          </label>)}
        </fieldset>
      </details> : <Select label="Driver" value={widget.driverId ? chosen ?? "" : ""} options={driverOptions}
        onChange={event => onChange({ driverId: event.target.value })} />}
      {showChannel && <Select label="Channel" value={channel ?? ""} options={channelOptions}
        onChange={event => onChange({ channel: event.target.value })} />}
      {widget.kind === "line-chart" && <Select label="Horizontal axis" value={widget.axis ?? "time"}
        options={[{ value: "time", label: "Time" }, { value: "distance", label: "Lap distance" }]}
        onChange={event => onChange({ axis: event.target.value === "distance" ? "distance" : "time" })} />}
    </div>}
    {showChannel && !channel ? <p className={styles.muted}>This saved channel is unavailable.</p>
      : <WidgetContent widget={widget} model={model} drivers={widget.kind === "circular-map" ? drivers : plotted}
        driver={driver?.data} channel={channel ?? "speed"} />}
  </>;
}
