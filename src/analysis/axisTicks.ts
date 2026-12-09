import type { ChannelInfo } from "./channelInfo";
import { formatFixed } from "./numbers.ts";

export type Domain = readonly [number, number];

export interface Tick {
  value: number;
  label: string;
}

export const tickCount = 5;
export const tickCharWidth = 7;

export function niceStep(span: number, count: number, integer = false): number {
  if (!(span > 0) || !(count > 0)) return 1;
  const raw = span / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  const step = nice * power;
  return integer ? Math.max(1, Math.round(step)) : step;
}

export function stepDigits(step: number): number {
  if (!(step > 0) || step >= 1) return 0;
  return Math.min(6, Math.ceil(-Math.log10(step) - 1e-9));
}

export function niceTicks(domain: Domain, count = tickCount, integer = false): { values: number[]; digits: number } {
  const [low, high] = domain;
  if (!Number.isFinite(low) || !Number.isFinite(high)) return { values: [], digits: 0 };
  if (high <= low) return { values: [low], digits: 0 };
  const step = niceStep(high - low, count, integer);
  const first = Math.ceil(low / step - 1e-9);
  const last = Math.floor(high / step + 1e-9);
  const values: number[] = [];
  for (let index = first; index <= last && values.length <= count * 3; index++) values.push(Number((index * step).toPrecision(12)));
  return { values, digits: stepDigits(step) };
}

export function valueDomain(extent: Domain | undefined, info: Pick<ChannelInfo, "percent">): Domain | undefined {
  if (!extent) return undefined;
  const [low, high] = extent;
  if (!Number.isFinite(low) || !Number.isFinite(high)) return undefined;
  if (high > low) {
    const pad = (high - low) * 0.05;
    return [low - pad, high + pad];
  }
  const pad = low !== 0 ? Math.abs(low) * 0.05 : info.percent ? 0.01 : 1;
  return [low - pad, high + pad];
}

export function axisDomain(extent: Domain | undefined, range?: { x0: number; x1: number }): Domain | undefined {
  if (range && Number.isFinite(range.x0) && Number.isFinite(range.x1) && range.x0 < range.x1) return [range.x0, range.x1];
  if (!extent) return undefined;
  return extent[1] > extent[0] ? extent : [extent[0] - 0.5, extent[1] + 0.5];
}

export function valueTicks(domain: Domain, info: Pick<ChannelInfo, "percent" | "discrete">): Tick[] {
  const scale = info.percent ? 100 : 1;
  const shown: Domain = [domain[0] * scale, domain[1] * scale];
  const { values, digits } = niceTicks(shown, tickCount, Boolean(info.discrete));
  return values.map(value => ({ value: value / scale, label: formatFixed(value, digits) }));
}

export function positionTicks(domain: Domain): Tick[] {
  const { values, digits } = niceTicks(domain);
  return values.map(value => ({ value, label: formatFixed(value, digits) }));
}

export function labelWidth(labels: readonly string[], charWidth = tickCharWidth): number {
  const longest = labels.reduce((width, label) => Math.max(width, label.length), 0);
  return Math.max(32, Math.ceil(longest * charWidth) + 12);
}
