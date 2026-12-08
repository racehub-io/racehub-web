export const monitorChannels = ["car_position", "lap_number", "lap_distance", "speed", "throttle", "brake", "gear", "engine_rpm"] as const;
export type MonitorChannel = typeof monitorChannels[number];
export interface Measurement { value: number; receivedAt: number; time: number; family?: number; clock: "source" | "row" }
export interface MonitorDriver {
  id: string; name?: string; carIndex?: number; player: boolean;
  receivedAt: number; time: number; family?: number;
  values: Partial<Record<MonitorChannel, Measurement>>;
  speed: Array<{ at: number; value: number; time: number }>;
}
export interface MonitorState { drivers: Map<string, MonitorDriver>; rows: number; lastBatchAt?: number; sourceSession?: string }
export const emptyMonitor = (): MonitorState => ({ drivers: new Map(), rows: 0 });
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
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
      const lapClock = finite(explicitClock) ? explicitClock :
        (simulator === "f1" && ["lap_number", "lap_distance"].includes(channel) || simulator === "rfactor2" && channel === "lap_distance") && finite(row.lap_source_time) ? row.lap_source_time : undefined;
      let valueFamily = family;
      if (lapClock !== undefined) {
        time = lapClock; clock = "source";
        if (simulator === "f1" && ["lap_number", "lap_distance"].includes(channel)) valueFamily = 2;
        if (simulator === "rfactor2" && channel === "lap_number") valueFamily = 0;
        if (simulator === "rfactor2" && channel === "lap_distance") valueFamily = 1;
      }
      const old = driver.values[channel];
      if (old && time <= old.time) continue;
      driver.values[channel] = { value: row[channel], receivedAt, time, family: valueFamily, clock };
      if (channel === "speed") driver.speed = [...driver.speed.filter(point => receivedAt - point.at <= 60_000),
        { at: receivedAt, value: row[channel], time }].slice(-120);
    }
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
