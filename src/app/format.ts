type GameId = "f1" | "iracing" | "rfactor2";

const gameNames: Record<GameId, string> = { f1: "F1", iracing: "iRacing", rfactor2: "rFactor 2" };

const missing = "Not received";

export function gameName(simulator: GameId): string {
  return gameNames[simulator];
}

function decimal(value: number, digits: number): string {
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

export function formatCount(value: number): string {
  if (!Number.isFinite(value)) return missing;
  return new Intl.NumberFormat().format(value);
}

export function countWithNoun(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

export function engineLabel(engine: "native" | "javascript", sampleHz?: number | null): string {
  if (engine === "native") return "Native Parquet - source rate";
  if (sampleHz === undefined || sampleHz === null || !Number.isFinite(sampleHz)) return "Sampled JSON";
  return `Sampled JSON - ${formatCount(sampleHz)} per second per driver`;
}

export function withUnit(value: string | number, unit: string): string {
  return `${value}\u00a0${unit}`;
}

export function formatAge(ms: number): string {
  if (!Number.isFinite(ms)) return missing;
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 60) return withUnit(decimal(Math.floor(seconds * 10) / 10, 1), "s");
  const whole = Math.floor(seconds);
  if (whole < 3600) return `${withUnit(Math.floor(whole / 60), "min")} ${withUnit(whole % 60, "s")}`;
  return `${withUnit(Math.floor(whole / 3600), "h")} ${withUnit(Math.floor((whole % 3600) / 60), "min")}`;
}

const byteUnits = ["KiB", "MiB", "GiB", "TiB"] as const;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return missing;
  if (bytes < 1024) return withUnit(formatCount(Math.round(bytes)), "B");
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < byteUnits.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return withUnit(decimal(value, 1), byteUnits[unit]);
}

export function formatDateTime(iso: string): string {
  if (!iso.trim()) return missing;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function carSlotFromId(participantId: string): number | undefined {
  const parts = participantId.split(":");
  if (parts.length < 3 || parts.some(part => !part)) return undefined;
  const slot = parts[parts.length - 1];
  return /^\d+$/.test(slot) ? Number(slot) : undefined;
}

export function participantLabel(input: { name?: string; participantId: string; carIndex?: number }): string {
  const name = input.name?.trim();
  if (name) return name;
  const slot = input.carIndex !== undefined && Number.isInteger(input.carIndex) && input.carIndex >= 0
    ? input.carIndex : carSlotFromId(input.participantId);
  return slot === undefined ? input.participantId : `Car slot ${slot}`;
}
