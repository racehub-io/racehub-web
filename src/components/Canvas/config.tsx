export interface WorkspaceChart {
  id: string;
  parameter: string;
  collapsed: boolean;
}

export interface WorkspaceSettings {
  charts: WorkspaceChart[];
  showDelta: boolean;
  showMap: boolean;
}

export const chartLimit = 12;
export const defaultWorkspace: WorkspaceSettings = {
  charts: [{ id: "speed", parameter: "speed", collapsed: false }],
  showDelta: true,
  showMap: false,
};

export const presets = {
  driving: { label: "Driver inputs", channels: ["speed", "throttle", "brake"] },
  braking: { label: "Braking", channels: ["speed", "brake", "steer", "steer_angle"] },
  powertrain: { label: "Powertrain", channels: ["speed", "gear", "engine_rpm", "throttle"] },
};

export function readWorkspace(key: string): WorkspaceSettings {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    if (value && typeof value.showDelta === "boolean" && typeof value.showMap === "boolean" &&
      Array.isArray(value.charts) && value.charts.length <= chartLimit &&
      new Set(value.charts.map((chart: WorkspaceChart) => chart?.id)).size === value.charts.length &&
      value.charts.every((chart: WorkspaceChart) => chart && typeof chart.id === "string" &&
        /^[a-zA-Z0-9-]{1,80}$/.test(chart.id) && typeof chart.parameter === "string" &&
        chart.parameter.length > 0 && chart.parameter.length <= 100 && typeof chart.collapsed === "boolean")) return value;
  } catch { /* Use the initial workspace when saved preferences cannot be read. */ }
  return defaultWorkspace;
}
