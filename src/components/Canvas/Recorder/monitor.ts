export const monitorChannels = ["car_position", "lap_number", "lap_distance", "speed", "throttle", "brake", "gear", "engine_rpm"] as const;
export type MonitorChannel = typeof monitorChannels[number];

const sessionChannels = ["track_length", "air_temperature", "track_temperature", "weather"] as const;
const lapChannels = ["car_position", "lap_number", "laps_completed", "lap_distance", "lap_time", "last_lap_time", "total_distance", "sector", "pit_status"] as const;
const motionChannels = ["world_x", "world_z"] as const;
const statusChannels = ["fuel_in_tank", "tyre_age", "tyre_compound"] as const;
const damageChannels = ["front_left_wing_damage", "front_right_wing_damage", "rear_wing_damage",
  "floor_damage", "diffuser_damage", "sidepod_damage", "gear_box_damage", "engine_damage"] as const;
const wheelTemperatures = ["tyre_surface_temperature", "tyre_inner_temperature", "brake_temperature", "tyre_pressure"] as const;
const wheelDamage = ["tyre_wear", "tyre_damage", "brake_damage"] as const;
const wheels = ["FL", "FR", "RL", "RR"] as const;
const wheelDamageChannels = wheelDamage.flatMap(channel => wheels.map(wheel => `${channel}_${wheel}` as const));
export const dashboardChannels = [
  ...sessionChannels, ...lapChannels, ...motionChannels, ...statusChannels, ...damageChannels,
  "speed", "throttle", "brake", "gear", "engine_rpm", "steer", "steer_angle", "clutch", "drs", "engine_temperature",
  ...wheelTemperatures.flatMap(channel => wheels.map(wheel => `${channel}_${wheel}` as const)),
  ...wheelDamageChannels,
] as const;
export type DashboardChannel = typeof dashboardChannels[number];
export interface Measurement { value: number; receivedAt: number; time: number; family?: number; clock: "source" | "row" }
type HistoryPoint = { at: number; value: number; time: number };
export interface MonitorDriver {
  id: string; name?: string; carIndex?: number; player: boolean;
  receivedAt: number; time: number; family?: number;
  values: Partial<Record<MonitorChannel, Measurement>>;
  speed: Array<{ at: number; value: number; time: number }>;
  dashboardValues?: Partial<Record<DashboardChannel, Measurement>>;
  dashboardHistory?: Partial<Record<DashboardChannel, ReadonlyArray<HistoryPoint>>>;
  laps?: ReadonlyArray<{ number: number; timeMs: number }>;
}
export interface MonitorState { drivers: Map<string, MonitorDriver>; rows: number; lastBatchAt?: number; sourceSession?: string }
export const emptyMonitor = (): MonitorState => ({ drivers: new Map(), rows: 0 });
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

const dashboardClocks = new Map<DashboardChannel, { key: string; family: number }>();
for (const { channels, key, family } of [
  { channels: sessionChannels, key: "session_source_time", family: 1 },
  { channels: lapChannels, key: "lap_source_time", family: 2 },
  { channels: motionChannels, key: "world_source_time", family: 0 },
  { channels: statusChannels, key: "status_source_time", family: 7 },
  { channels: [...damageChannels, ...wheelDamageChannels], key: "damage_source_time", family: 10 },
]) {
  for (const channel of channels) dashboardClocks.set(channel, { key, family });
}

function collectDashboard(driver: MonitorDriver, row: Record<string, unknown> & { sessionTime: number },
  receivedAt: number, simulator: string, native: boolean): void {
  const previous = driver.dashboardValues;
  const values = { ...previous };
  const history = { ...driver.dashboardHistory };
  for (const channel of dashboardChannels) {
    const value = row[channel];
    if (!finite(value)) continue;
    const source = dashboardClocks.get(channel);
    const fieldTime = row[`${channel}_source_time`];
    const telemetryLap = simulator === "rfactor2" && (!native || driver.family === 0) &&
      (channel === "lap_number" || channel === "lap_time");
    const groupTime = !telemetryLap && source && row[source.key];
    const sourceTime = finite(fieldTime) ? fieldTime : finite(groupTime) ? groupTime : undefined;
    const family = simulator === "f1" && sourceTime !== undefined ? source?.family ?? driver.family : driver.family;
    const old = values[channel];
    const carriedSessionValue = simulator === "f1" && native && sourceTime === undefined && source?.family === 1 && family !== 1;
    if (carriedSessionValue && (channel !== "track_length" || old)) continue;
    const time = sourceTime ?? row.sessionTime;
    const confirmedLength = simulator === "f1" && native && channel === "track_length" && driver.family === 1 && old?.clock === "row";
    if (old && time <= old.time && !confirmedLength) continue;
    const clock = !carriedSessionValue && (native || sourceTime !== undefined) ? "source" : "row";
    values[channel] = { value, receivedAt, time, family: carriedSessionValue ? undefined : family, clock };
    const points = confirmedLength ? [] : history[channel] ?? [];
    const latest = points.at(-1);
    if (!latest || time - latest.time >= 0.1 || receivedAt - latest.at > 3_000) {
      history[channel] = [...points.filter(point => receivedAt - point.at <= 60_000),
        { at: receivedAt, value, time }].slice(-120);
    }
  }
  driver.dashboardValues = values;
  driver.dashboardHistory = history;
  const scoringLaps = simulator === "rfactor2";
  const lapChannel = scoringLaps ? "laps_completed" : "lap_number";
  const oldLap = previous?.[lapChannel];
  const lap = values[lapChannel];
  const finish = values.last_lap_time;
  const scoringTime = row.lap_source_time;
  const completedLap = (lap?.value ?? 0) - (scoringLaps ? 0 : 1);
  if (oldLap && lap && finish && Number.isSafeInteger(completedLap) && completedLap > 0 &&
    lap.value > oldLap.value && (!scoringLaps || (
      finite(scoringTime) && scoringTime >= 0 && scoringTime === lap.time && lap.value === oldLap.value + 1
    )) &&
    lap.time > oldLap.time && finish.time === lap.time && finish.value > 0 &&
    !driver.laps?.some(item => item.number === completedLap)) {
    driver.laps = [...driver.laps ?? [], { number: completedLap, timeMs: finish.value }].slice(-100);
  }
}
export function validMonitorRow(row: unknown): row is Record<string, unknown> & { participantId: string; sessionTime: number } {
  return !!row && typeof row === "object" && !Array.isArray(row) &&
    typeof (row as Record<string, unknown>).participantId === "string" &&
    (row as Record<string, unknown>).participantId !== "" &&
    String((row as Record<string, unknown>).participantId).length <= 240 &&
    finite((row as Record<string, unknown>).sessionTime) && Number((row as Record<string, unknown>).sessionTime) >= 0;
}
export function hasDrivingData(rows: unknown[]) {
  return rows.some(row => validMonitorRow(row) && ["speed", "throttle", "brake", "steer", "gear", "engine_rpm"].some(key => finite(row[key])));
}

export function mergeMonitor(previous: MonitorState, rows: unknown[], receivedAt: number, simulator: string, native: boolean): MonitorState {
  const drivers = new Map(previous.drivers);
  let sourceSession = previous.sourceSession;
  let accepted = 0;
  for (const row of rows) {
    if (!validMonitorRow(row)) continue;
    if (typeof row.sessionId === "string" && row.sessionId) {
      if (sourceSession !== undefined && sourceSession !== row.sessionId) drivers.clear();
      sourceSession = row.sessionId;
    }
    const before = drivers.get(row.participantId);
    if (!before && drivers.size >= 256) continue;
    const family = finite(row.packetId) ? row.packetId : undefined;
    const driver: MonitorDriver = { ...before, id: row.participantId, player: before?.player || false,
      receivedAt, time: row.sessionTime, family, values: { ...before?.values }, speed: before?.speed || [] };
    if (typeof row.participant_name === "string" && row.participant_name.trim()) driver.name = row.participant_name.slice(0, 240);
    if (finite(row.carIndex)) driver.carIndex = row.carIndex;
    if (finite(row.playerCarIndex) && finite(row.carIndex)) driver.player = row.playerCarIndex === row.carIndex;
    for (const channel of monitorChannels) {
      if (!finite(row[channel])) continue;
      let time = row.sessionTime;
      let clock: Measurement["clock"] = native ? "source" : "row";
      const explicitClock = row[`${channel}_source_time`];
      const f1Lap = simulator === "f1" && ["car_position", "lap_number", "lap_distance"].includes(channel);
      const rf2Scoring = simulator === "rfactor2" && ["car_position", "lap_distance"].includes(channel);
      const lapClock = finite(explicitClock) ? explicitClock :
        (f1Lap || rf2Scoring) && finite(row.lap_source_time) ? row.lap_source_time : undefined;
      let valueFamily = family;
      if (lapClock !== undefined) {
        time = lapClock; clock = "source";
        if (f1Lap) valueFamily = 2;
        if (simulator === "rfactor2" && channel === "lap_number") valueFamily = 0;
        if (rf2Scoring) valueFamily = 1;
      }
      const old = driver.values[channel];
      if (old && time <= old.time) continue;
      driver.values[channel] = { value: row[channel], receivedAt, time, family: valueFamily, clock };
      if (channel === "speed") driver.speed = [...driver.speed.filter(point => receivedAt - point.at <= 60_000),
        { at: receivedAt, value: row[channel], time }].slice(-120);
    }
    collectDashboard(driver, row, receivedAt, simulator, native);
    drivers.set(driver.id, driver);
    accepted++;
  }
  return { drivers, rows: previous.rows + accepted, sourceSession, lastBatchAt: accepted ? receivedAt : previous.lastBatchAt };
}

export interface Traffic { key: string; count?: number; at: number; changedAt?: number; rate?: number; window?: number }
export function observeTraffic(before: Traffic | undefined, key: string, count: number | undefined, at: number, packetAt?: number): Traffic {
  const changedAt = finite(packetAt) ? packetAt : before?.key === key ? before.changedAt : undefined;
  if (before?.key !== key || !finite(before.count) || !finite(count) || count < before.count) return { key, count, at, changedAt };
  if (at - before.at < 1000) return { ...before, changedAt };
  const window = at - before.at;
  return { key, count, at, changedAt, rate: (count - before.count) * 1000 / window, window };
}
