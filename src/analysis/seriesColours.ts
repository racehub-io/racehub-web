import { seriesDash, seriesPalette } from "../styles/series.ts";

export const minimumSeriesContrast = 3;
export const referenceStrokeWidth = 3;
export const seriesStrokeWidth = 2;

export const seriesCopy = {
  hardToSee: "This colour is hard to see on the chart background.",
} as const;

export interface SeriesStyle {
  lapId: string;
  colour: string;
  dash: string;
  slot?: number;
  reference: boolean;
  strokeWidth: number;
}

const normal = (colour: string) => colour.trim().toLowerCase();

function paletteIndex(colour: string): number {
  return seriesPalette.findIndex(value => value === normal(colour));
}

export function nextSeriesColour(usedColours: string[]): string {
  const counts = seriesPalette.map(colour => usedColours.filter(used => normal(used) === colour).length);
  const fewest = Math.min(...counts);
  return seriesPalette[counts.indexOf(fewest)];
}

export function assignSeriesColour(colours: Record<string, string>, selectedLapIds: string[]): string {
  return nextSeriesColour(selectedLapIds.map(id => colours[id]).filter((colour): colour is string => typeof colour === "string"));
}

export function pruneSeriesColours(colours: Record<string, string>, selectedLapIds: string[]): Record<string, string> {
  return Object.fromEntries(selectedLapIds.filter(id => typeof colours[id] === "string").map(id => [id, colours[id]]));
}

export function seriesStyles(selectedLapIds: string[], colours: Record<string, string>, referenceId?: string): Record<string, SeriesStyle> {
  const seen = new Map<string, number>();
  return Object.fromEntries(selectedLapIds.map(lapId => {
    const colour = colours[lapId] ?? seriesPalette[0];
    const repeat = seen.get(normal(colour)) ?? 0;
    seen.set(normal(colour), repeat + 1);
    const index = paletteIndex(colour);
    const reference = lapId === referenceId;
    const style: SeriesStyle = {
      lapId, colour, dash: seriesDash[repeat % seriesDash.length], reference,
      strokeWidth: reference ? referenceStrokeWidth : seriesStrokeWidth,
      ...(index >= 0 && repeat < seriesDash.length ? { slot: repeat * seriesPalette.length + index } : {}),
    };
    return [lapId, style];
  }));
}

function channel(hex: string, offset: number): number {
  const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number | undefined {
  if (!/^#[0-9a-f]{6}$/i.test(hex.trim())) return undefined;
  const value = hex.trim();
  return 0.2126 * channel(value, 1) + 0.7152 * channel(value, 3) + 0.0722 * channel(value, 5);
}

export function contrastRatio(foreground: string, background: string): number | undefined {
  const first = luminance(foreground);
  const second = luminance(background);
  if (first === undefined || second === undefined) return undefined;
  const [light, dark] = [first, second].sort((left, right) => right - left);
  return (light + 0.05) / (dark + 0.05);
}

export function colourWarning(colour: string, background: string): string | undefined {
  const ratio = contrastRatio(colour, background);
  return ratio !== undefined && ratio < minimumSeriesContrast ? seriesCopy.hardToSee : undefined;
}
