export const widgetLabels = {
  recorder: "Recorder",
  value: "Value display",
  "line-chart": "Line chart",
  "circular-map": "Circular map",
  damage: "Damage",
  weather: "Weather",
  "tyre-wear": "Tyre wear and pit",
  "tyre-temperature": "Tyre temperatures",
  "lap-chart": "Lap chart",
} as const;

export type WidgetKind = keyof typeof widgetLabels;
export interface WidgetSettings { channel?: string; driverId?: string; driverIds?: string[]; axis?: "time" | "distance" }
export interface WidgetRect { x: number; y: number; w: number; h: number }
export interface DashboardWidget extends WidgetRect, WidgetSettings {
  id: string;
  kind: WidgetKind;
}

const prefixes: Record<WidgetKind, string> = {
  recorder: "recorder", value: "value-display", "line-chart": "line-chart", "circular-map": "circular-map",
  damage: "temperature-display", weather: "weather-display", "tyre-wear": "pit-tyre-wear-display",
  "tyre-temperature": "tyre-temps-display", "lap-chart": "lap-chart-display",
};
export const widgetKinds = Object.keys(widgetLabels) as WidgetKind[];
const defaultWidgets: DashboardWidget[] = [
  { id: "value-display_0", kind: "value", channel: "speed", x: 0, y: 0, w: 6, h: 4 },
  { id: "line-chart_0", kind: "line-chart", channel: "speed", axis: "time", x: 6, y: 0, w: 18, h: 4 },
  { id: "circular-map_0", kind: "circular-map", x: 0, y: 4, w: 12, h: 5 },
  { id: "tyre-temps-display_0", kind: "tyre-temperature", x: 12, y: 4, w: 12, h: 5 },
];

export const dashboardColumns = 24;
export const dashboardRowSize = 48;
export const maxWidgets = 32;
export const maxViewBytes = 128 * 1024;
const maxRows = 320;
const layoutKey = "racehub:live-dashboard";
const legacyLayoutKey = "racehub.layout";
const breakpoints = { lg: 24, md: 20, sm: 16, xs: 12, xxs: 8 } as const;

export function defaultDashboard(): DashboardWidget[] {
  return defaultWidgets.map(widget => ({ ...widget }));
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function slotId(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return String(value);
  return typeof value === "string" && value.length > 0 && value.length <= 160 && !/\s/.test(value) ? value : undefined;
}

function readSettings(value: unknown, kind: WidgetKind): WidgetSettings {
  const settings = record(value);
  const channel = settings?.selectedParameter;
  const participant = settings?.selectedParticipantId;
  const driverIds = Array.isArray(participant)
    ? Array.from(new Set(participant.slice(0, 256).map(slotId).filter(id => id !== undefined))) : undefined;
  return {
    channel: typeof channel === "string" && /^[\w.-]{1,96}$/.test(channel) ? channel : undefined,
    driverId: driverIds?.[0] ?? slotId(participant),
    driverIds,
    axis: kind === "line-chart" ? settings?.axis === "time" ? "time" : "distance" : undefined,
  };
}

function overlapping(first: WidgetRect, second: WidgetRect): boolean {
  return first.x < second.x + second.w && second.x < first.x + first.w
    && first.y < second.y + second.h && second.y < first.y + first.h;
}

function place(widget: DashboardWidget, occupied: readonly DashboardWidget[]): DashboardWidget | undefined {
  let y = widget.y;
  while (y + widget.h <= maxRows) {
    const collision = occupied.find(other => overlapping({ ...widget, y }, other));
    if (!collision) return { ...widget, y };
    y = collision.y + collision.h;
  }
  return undefined;
}

function validRect(rect: Record<string, unknown>, columns: number): rect is Record<string, unknown> & WidgetRect {
  const { x, y, w, h } = rect;
  return typeof x === "number" && typeof y === "number" && typeof w === "number" && typeof h === "number"
    && [x, y, w, h].every(Number.isSafeInteger)
    && x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= columns && y + h <= maxRows;
}

export function parseDashboardView(text: string): DashboardWidget[] | undefined {
  if (text.length > maxViewBytes) return undefined;
  let source: Record<string, unknown> | undefined;
  try { source = record(JSON.parse(text)); }
  catch { return undefined; }
  const canvas = source?.canvas;
  const layouts = record(source?.layouts);
  if (!Array.isArray(canvas) || canvas.length > maxWidgets || !layouts) return undefined;
  const viewport = (Object.keys(breakpoints) as Array<keyof typeof breakpoints>)
    .find(key => Array.isArray(layouts[key]) && (layouts[key].length || !canvas.length));
  if (!viewport) return undefined;
  const columns = breakpoints[viewport];
  const entries = layouts[viewport] as unknown[];
  if (entries.length > maxWidgets) return undefined;
  const positions = new Map<string, WidgetRect>();
  for (const entry of entries) {
    const rect = record(entry);
    if (!rect || typeof rect.i !== "string" || positions.has(rect.i) || !validRect(rect, columns)) return undefined;
    const x = Math.round(rect.x * dashboardColumns / columns);
    const w = Math.round((rect.x + rect.w) * dashboardColumns / columns) - x;
    positions.set(rect.i, { x, y: rect.y, w, h: rect.h });
  }
  const ids = new Set<string>();
  const widgets: DashboardWidget[] = [];
  const settings = record(source?.propertySelectors);
  for (const id of canvas) {
    if (typeof id !== "string" || !/^[\w-]{1,96}$/.test(id) || ids.has(id)) return undefined;
    ids.add(id);
    const kind = widgetKinds.find(item => id.split("_")[0] === prefixes[item]);
    const rect = positions.get(id);
    if (!kind || !rect) return undefined;
    const widget = place({ id, kind, ...rect, ...readSettings(settings?.[id], kind) }, widgets);
    if (!widget) return undefined;
    widgets.push(widget);
  }
  return widgets;
}

export function serializeDashboardView(widgets: readonly DashboardWidget[]): string {
  const legacyId = (id: string) => /^(0|[1-9]\d*)$/.test(id) && Number.isSafeInteger(Number(id)) ? Number(id) : id;
  return JSON.stringify({
    canvas: widgets.map(widget => widget.id),
    layouts: { lg: widgets.map(({ id, x, y, w, h }) => ({ i: id, x, y, w, h })) },
    propertySelectors: Object.fromEntries(widgets.map(widget => [widget.id, {
      selectedParameter: widget.channel,
      selectedParticipantId: widget.driverIds?.map(legacyId) ?? (widget.driverId === undefined ? undefined : legacyId(widget.driverId)),
      axis: widget.axis ?? (widget.kind === "line-chart" ? "time" : undefined),
    }])),
  }, null, 2);
}

export function readDashboardView(): DashboardWidget[] {
  try {
    const saved = globalThis.localStorage?.getItem(layoutKey) ?? globalThis.localStorage?.getItem(legacyLayoutKey);
    return saved !== null && saved !== undefined ? parseDashboardView(saved) ?? defaultDashboard() : defaultDashboard();
  } catch { return defaultDashboard(); }
}

export function storeDashboardView(widgets: readonly DashboardWidget[]): boolean {
  try {
    globalThis.localStorage.setItem(layoutKey, serializeDashboardView(widgets));
    return true;
  } catch { return false; }
}

export function addDashboardWidget(widgets: DashboardWidget[], kind: WidgetKind): DashboardWidget[] {
  if (widgets.length >= maxWidgets) return widgets;
  const prefix = prefixes[kind];
  const ids = new Set(widgets.map(widget => widget.id));
  let suffix = 0;
  while (ids.has(`${prefix}_${suffix}`)) suffix++;
  const id = `${prefix}_${suffix}`;
  const w = kind === "value" ? 6 : 12;
  const h = kind === "value" ? 4 : 5;
  const candidate: DashboardWidget = { id, kind, x: 0, y: 0, w, h, axis: kind === "line-chart" ? "time" : undefined };
  for (let x = 0; x <= dashboardColumns - w; x += w) {
    const widget = place({ ...candidate, x }, widgets);
    if (widget && widget.y === 0) return [...widgets, widget];
  }
  const widget = place(candidate, widgets);
  return widget ? [...widgets, widget] : widgets;
}

export function moveDashboardWidget(widgets: DashboardWidget[], id: string, rect: WidgetRect): DashboardWidget[] {
  const source = widgets.find(widget => widget.id === id);
  if (!source) return widgets;
  const w = Math.max(1, Math.min(dashboardColumns, rect.w));
  const h = Math.max(1, Math.min(maxRows, rect.h));
  const x = Math.max(0, Math.min(dashboardColumns - w, rect.x));
  const y = Math.max(0, Math.min(maxRows - h, rect.y));
  if (source.x === x && source.y === y && source.w === w && source.h === h) return widgets;
  const placed = [{ ...source, x, y, w, h }];
  for (const other of widgets) {
    if (id === other.id) continue;
    const widget = place(other, placed);
    if (!widget) return widgets;
    placed.push(widget);
  }
  return placed;
}
