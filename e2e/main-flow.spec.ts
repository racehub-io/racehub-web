import { createSocket } from "node:dgram";
import { readFile } from "node:fs/promises";
import { env } from "node:process";
import { expect, test, type Page } from "@playwright/test";
import { replay } from "./replay";

async function startReplay(page: Page, origin: string, year: 2024 | 2025, scope: string, drivers: number,
  inputMode: "extended" | "recorded" = "extended") {
  const statusUrl = `${origin}/api/status`;
  await page.getByRole("combobox", { name: "Engine" }).selectOption("javascript");
  await page.getByRole("radio", { name: scope }).click();
  await page.getByRole("textbox", { name: "Name", exact: true }).fill(`F1 ${year} replay`);
  const start = page.getByRole("button", { name: "Start recording", exact: true });
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await start.tap();
  else await start.click();
  const stop = page.getByRole("button", { name: "Stop and save", exact: true });
  await expect(stop).toBeEnabled();

  const response = await page.request.get(statusUrl);
  await expect(response).toBeOK();
  const { ports } = await response.json();
  await replay(year, ports.f1, inputMode);
  await expect.poll(async () => {
    const response = await page.request.get(statusUrl);
    return (await response.json()).sampleCount;
  }).toBeGreaterThanOrEqual(inputMode === "recorded" ? 1 : 6);
  await expect(page.getByRole("heading", { name: `Drivers (${drivers})`, exact: true })).toBeVisible();
  return stop;
}

async function loadDashboardView(page: Page, name: string, buffer: Buffer) {
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("region", { name: "Live dashboard", exact: true })
      .getByRole("button", { name: "Load view", exact: true }).click(),
  ]);
  await chooser.setFiles({ name, mimeType: "application/json", buffer });
}

async function record(page: Page, origin: string, year: 2024 | 2025, scope: string, drivers: number) {
  const stop = await startReplay(page, origin, year, scope, drivers);
  await stop.click();
  await expect(page.getByRole("button", { name: "Show in Sessions" })).toBeVisible();
}

test.afterEach(async ({ request }, result) => {
  if (result.status === result.expectedStatus) return;
  const origin = `http://127.0.0.1:${env.RACEHUB_E2E_PORT}`;
  const status = await request.get(origin + "/api/status");
  if (status.ok() && (await status.json()).recording) await request.post(origin + "/api/recording/stop");
});

test("record F1 fixtures and draw a saved lap in Analyse", async ({ page }) => {
  const origin = `http://127.0.0.1:${env.RACEHUB_E2E_PORT}`;
  await page.goto(origin);
  await page.getByRole("link", { name: "Live", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Live", level: 1 })).toBeVisible();

  await test.step("Record F1 24 through Live", async () => {
    await record(page, origin, 2024, "Your car only", 1);
  });
  await test.step("Record F1 25 through Live", async () => {
    const other = await page.context().newPage();
    await other.goto(origin + "/live");
    await expect(other.getByRole("button", { name: "Start recording", exact: true })).toBeEnabled();
    const stop = await startReplay(page, origin, 2025, "All drivers", 7, "recorded");
    const dashboard = page.getByRole("region", { name: "Live dashboard", exact: true });
    const chart = dashboard.getByRole("article", { name: "Line chart", exact: true });
    await dashboard.getByRole("button", { name: "Edit dashboard", exact: true }).click();
    await chart.getByRole("combobox", { name: "Channel", exact: true }).selectOption("car_position");
    await chart.getByText("Drivers", { exact: true }).click();
    const selected = chart.getByRole("group", { name: "Chart drivers" }).getByRole("checkbox");
    await expect(selected).toHaveCount(7);
    for (const [index, checkbox] of (await selected.all()).entries()) {
      const checked = index < 5;
      if (await checkbox.isChecked() !== checked) await checkbox.click();
      await expect(checkbox).toBeChecked({ checked });
    }

    await test.step("Keep both driver edits from two tabs", async () => {
      await other.getByRole("button", { name: "Edit dashboard", exact: true }).click();
      const otherChart = other.getByRole("article", { name: "Line chart", exact: true });
      await otherChart.getByText("Drivers", { exact: true }).click();
      const otherSelected = otherChart.getByRole("group", { name: "Chart drivers" }).getByRole("checkbox");
      await expect(otherSelected.nth(4)).toBeChecked();
      const unlock = await page.evaluateHandle(() => new Promise<() => void>(ready => {
        void navigator.locks.request("racehub:live-dashboard", () => new Promise<void>(release => ready(release)));
      }));
      try {
        await selected.nth(5).click();
        await otherSelected.nth(6).click();
        await expect.poll(() => page.evaluate(async () =>
          (await navigator.locks.query()).pending?.filter(lock => lock.name === "racehub:live-dashboard").length)).toBe(2);
      } finally {
        await unlock.evaluate(release => release());
      }
      await expect(selected.nth(6)).toBeChecked();
      await expect(otherSelected.nth(5)).toBeChecked();
      await selected.nth(5).click();
      await expect(selected.nth(5)).not.toBeChecked();
      await selected.nth(6).click();
      await expect(selected.nth(6)).not.toBeChecked();
      await other.close();
    });
    const series = chart.getByRole("img", { name: "Race position over the last 60 seconds" }).locator("g[data-series]");
    await expect(series).toHaveCount(5);
    const dash = series.nth(4).locator("polyline").first();
    await expect(dash).toHaveAttribute("stroke-dasharray", "8 4");
    await expect(chart.getByRole("listitem").nth(4).locator("svg line")).toHaveAttribute("stroke-dasharray", "8 4");
    await stop.click();
    await expect(page.getByRole("button", { name: "Show in Sessions" })).toBeVisible();
  });

  await page.getByRole("link", { name: "Sessions", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sessions", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open in Analyse: F1 2025 replay" })).toBeVisible();
  await page.getByRole("button", { name: "Open in Analyse: F1 2024 replay" }).click();
  await expect(page).toHaveURL(/\/analyse\/[a-f0-9-]+$/);
  await expect(page.getByRole("heading", { name: "Brazil", level: 1 })).toBeVisible();

  await page.getByRole("option", { name: /^L1, Lap 1,/ }).click();
  await page.getByRole("radio", { name: "Lap time (s)" }).click();
  const speed = page.getByRole("img", { name: /^Speed \(km\/h\)/ });
  await expect(speed.locator("g[data-series] path").first()).toHaveAttribute("d", /M[^ML]+L[^ML]+/);
});

test("arrange the live dashboard and read actual F1 telemetry", async ({ page }) => {
  const origin = `http://127.0.0.1:${env.RACEHUB_E2E_PORT}`;
  await page.goto(origin);
  await page.getByRole("link", { name: "Live", exact: true }).click();
  const dashboard = page.getByRole("region", { name: "Live dashboard", exact: true });
  const widget = (name: string) => dashboard.getByRole("article", { name, exact: true });
  const value = widget("Value display");
  const line = widget("Line chart");
  const edit = dashboard.getByRole("button", { name: "Edit dashboard", exact: true });
  await expect(value.getByText("Not received", { exact: true })).toBeVisible();
  await edit.click();

  const initialRow = await value.evaluate(element => element.style.gridRow);
  const initialColumn = await value.evaluate(element => element.style.gridColumn);
  await value.getByRole("button", { name: "Move Value display", exact: true }).press("ArrowDown");
  await expect.poll(() => value.evaluate(element => element.style.gridRow)).not.toBe(initialRow);
  const resize = value.getByRole("button", { name: "Resize Value display", exact: true });
  await resize.scrollIntoViewIfNeeded();
  const handle = await resize.boundingBox();
  if (!handle) throw new Error("The resize control is not visible.");
  const x = handle.x + handle.width / 2;
  const y = handle.y + handle.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 100, y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => value.evaluate(element => element.style.gridColumn)).not.toBe(initialColumn);
  const layout = await value.getAttribute("style");

  const type = dashboard.getByRole("combobox", { name: "Widget type" });
  const add = dashboard.getByRole("button", { name: "Add widget", exact: true });
  for (const label of ["Weather", "Damage", "Tyre wear and pit", "Lap chart", "Recorder"]) {
    await type.selectOption({ label });
    await add.click();
    await expect(widget(label)).toBeVisible();
  }
  await widget("Damage").getByRole("button", { name: "Remove Damage", exact: true }).click();
  await expect(widget("Damage")).toHaveCount(0);
  await expect(type).toBeFocused();
  await type.selectOption({ label: "Damage" });
  await add.click();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    dashboard.getByRole("button", { name: "Save view", exact: true }).click(),
  ]);
  const name = download.suggestedFilename();
  expect(name).toMatch(/\.rhview$/);
  const buffer = await readFile(await download.path());

  await page.reload();
  await expect(widget("Weather")).toBeVisible();
  await expect(value).toHaveAttribute("style", layout ?? "");
  await loadDashboardView(page, "broken.rhview", Buffer.from("{"));
  await expect(dashboard.getByRole("alert")).toContainText("Could not load this dashboard view");
  await expect(widget("Weather")).toBeVisible();
  await expect(value).toHaveAttribute("style", layout ?? "");

  const reset = dashboard.getByRole("button", { name: "Reset view", exact: true });
  await reset.press("Enter");
  const cancel = dashboard.getByRole("button", { name: "Cancel", exact: true });
  await expect(cancel).toBeFocused();
  await cancel.press("Escape");
  await expect(reset).toBeFocused();
  await expect(widget("Weather")).toBeVisible();
  await expect(value).toHaveAttribute("style", layout ?? "");
  await reset.click();
  await dashboard.getByRole("button", { name: "Reset dashboard", exact: true }).click();
  await expect(widget("Weather")).toHaveCount(0);

  await loadDashboardView(page, name, buffer);
  await expect(widget("Weather")).toBeVisible();
  await expect(value).toHaveAttribute("style", layout ?? "");
  await expect(widget("Weather").getByText("Not received", { exact: true }).first()).toBeVisible();

  await startReplay(page, origin, 2024, "Your car only", 1, "recorded");
  await expect(value.getByText("0.0 km/h", { exact: true })).toBeVisible();
  const freeze = page.getByRole("button", { name: "Freeze display", exact: true });
  await freeze.click();
  await expect(freeze).toHaveAttribute("aria-pressed", "true");
  await expect(value.getByText("0.0 km/h", { exact: true })).toBeVisible();
  const plot = line.getByRole("img", { name: "Speed over the last 60 seconds" });
  const speed = plot.locator("circle").first();
  await expect(speed).toBeVisible();
  await expect.poll(() => plot.evaluate((chart: SVGSVGElement) =>
    Math.abs(chart.getBoundingClientRect().width - chart.viewBox.baseVal.width))).toBeLessThanOrEqual(1);
  await expect(plot.locator("text").first()).toContainText("km/h");
  await expect(widget("Circular map").getByRole("img", { name: "Track positions by lap distance" }).locator("circle[data-player=true]")).toBeVisible();
  await expect(widget("Tyre temperatures").getByText(/^23(?:\.0+)? °C$/).first()).toBeVisible();
  await expect(widget("Weather").getByText("Storm", { exact: true })).toBeVisible();
  await expect(widget("Damage").getByText(/^0(?:\.0+)? %$/).first()).toBeVisible();
  await expect(widget("Tyre wear and pit").getByText("On track", { exact: true })).toBeVisible();
  await expect(widget("Lap chart").getByText("Waiting for a recorded lap time.", { exact: true })).toBeVisible();

  await edit.click();
  const channel = line.getByRole("combobox", { name: "Channel", exact: true });
  const axis = line.getByRole("combobox", { name: "Horizontal axis", exact: true });
  await channel.selectOption("lap_distance");
  await axis.selectOption("distance");
  const distance = line.getByRole("img", { name: "Lap distance by lap distance" }).locator("circle").first();
  await expect(distance).toBeVisible();
  await axis.selectOption("time");
  await channel.selectOption("speed");
  await expect(speed).toBeVisible();

  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(freeze).toHaveAttribute("aria-pressed", "false");
  await expect(value.getByText("(old)", { exact: true })).toBeVisible();
  await expect(value.getByText("0.0 km/h", { exact: true })).toBeVisible();

  const stop = widget("Recorder").getByRole("button", { name: "Stop and save from dashboard", exact: true });
  await page.context().setOffline(true);
  try {
    await expect(page.locator("[data-live-state]")).toHaveAttribute("data-live-state", "disconnected-recording", { timeout: 10000 });
    await expect(stop).toBeDisabled();
    await expect(value.getByText("0.0 km/h", { exact: true })).toBeVisible();
  } finally {
    await page.context().setOffline(false);
  }
  await expect(stop).toBeEnabled({ timeout: 15000 });
  await stop.click();
  await expect(page.getByRole("button", { name: "Show in Sessions" })).toBeVisible();
});

test.describe("Live on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

  test("edit and record by touch", async ({ page }) => {
    const origin = `http://127.0.0.1:${env.RACEHUB_E2E_PORT}`;
    await page.goto(origin);
    await page.getByRole("link", { name: "Live", exact: true }).tap();
    const dashboard = page.getByRole("region", { name: "Live dashboard", exact: true });
    const value = dashboard.getByRole("article", { name: "Value display", exact: true });
    const chart = dashboard.getByRole("article", { name: "Line chart", exact: true });
    await expect(value).toBeVisible();
    await expect.poll(async () => {
      const first = await value.boundingBox();
      const second = await chart.boundingBox();
      return first && second && first.y < second.y;
    }).toBe(true);
    const edit = dashboard.getByRole("button", { name: "Edit dashboard", exact: true });
    await edit.tap();
    await value.getByRole("button", { name: "Move Value display later", exact: true }).tap();
    await expect.poll(async () => {
      const first = await value.boundingBox();
      const second = await chart.boundingBox();
      return first && second && first.y > second.y;
    }).toBe(true);
    await edit.tap();

    await page.getByRole("button", { name: /^1 Source/ }).tap();
    const stop = await startReplay(page, origin, 2024, "Your car only", 1, "recorded");
    await expect(value.getByText("0.0 km/h", { exact: true })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await stop.tap();
    await expect(page.getByRole("button", { name: "Show in Sessions" })).toBeVisible();
    await page.getByRole("button", { name: "Open in Analyse", exact: true }).tap();
    await expect(page).toHaveURL(/\/analyse\/[a-f0-9-]+$/);
    await expect(page.getByRole("heading", { name: "Brazil", level: 1 })).toBeVisible();
  });
});

test("show a completed lap from original F1 packets in the native dashboard", async ({ page }) => {
  test.skip(!env.RACEHUB_NATIVE_BINARY, "Set RACEHUB_NATIVE_BINARY to check the native engine.");
  const origin = `http://127.0.0.1:${env.RACEHUB_E2E_PORT}`;
  const input = await readFile(new URL("../tests/recordings/2024.json", import.meta.url), "utf8");
  const grouped = new Map<bigint, { packet: Buffer; time: number }[]>();
  for (const line of input.trim().split("\n")) {
    const row = JSON.parse(line);
    if (row.parsed.m_header.m_packetId !== 2) continue;
    const packet = Buffer.from(row.message.data);
    const key = packet.readBigUInt64LE(7);
    const group = grouped.get(key) ?? [];
    group.push({ packet, time: row.parsed.m_header.m_sessionTime });
    grouped.set(key, group);
  }
  const frames = [...grouped.values()].filter(group => group.length === 2);
  expect(frames).toHaveLength(1);
  const [first, second] = frames[0].sort((left, right) => left.time - right.time);

  await page.goto(origin + "/live");
  await page.getByRole("combobox", { name: "Engine" }).selectOption("native");
  await page.getByRole("radio", { name: "All drivers" }).click();
  const dashboard = page.getByRole("region", { name: "Live dashboard", exact: true });
  const value = dashboard.getByRole("article", { name: "Value display" });
  const lap = dashboard.getByRole("article", { name: "Lap chart" });
  const edit = dashboard.getByRole("button", { name: "Edit dashboard", exact: true });
  await edit.click();
  await value.getByRole("combobox", { name: "Channel" }).selectOption("lap_number");
  await dashboard.getByRole("combobox", { name: "Widget type" }).selectOption("lap-chart");
  await dashboard.getByRole("button", { name: "Add widget", exact: true }).click();
  await expect(lap.getByText("Waiting for a recorded lap time.")).toBeVisible();

  const start = page.getByRole("button", { name: "Start recording", exact: true });
  const stop = page.getByRole("button", { name: "Stop and save", exact: true });
  await start.click();
  await expect(stop).toBeEnabled();
  const response = await page.request.get(origin + "/api/status");
  await expect(response).toBeOK();
  const { ports } = await response.json();
  const socket = createSocket("udp4");
  const send = (packet: Buffer) => new Promise<void>((resolve, reject) => {
    socket.send(packet, ports.f1, "127.0.0.1", error => error ? reject(error) : resolve());
  });
  try {
    await send(first.packet);
    const drivers = value.getByRole("combobox", { name: "Driver" });
    await drivers.selectOption({ label: "Car slot 19" });
    await expect(drivers.getByRole("option", { name: "Car slot 0", exact: true })).toHaveCount(0);
    await lap.getByRole("combobox", { name: "Driver" }).selectOption({ label: "Car slot 19" });
    await expect(value.getByText("1", { exact: true })).toBeVisible();
    await send(second.packet);
    await expect(value.getByText("3", { exact: true })).toBeVisible();
    await expect(lap.getByRole("row", { name: "2 1:27.861 Best" })).toBeVisible();
    await expect(lap.getByRole("row")).toHaveCount(2);
    await stop.click();
    await expect(page.getByRole("button", { name: "Show in Sessions" })).toBeVisible();
    await start.click();
    await expect(stop).toBeEnabled();
    await expect(lap.getByText("Waiting for a recorded lap time.")).toBeVisible();
    await stop.click();
    await expect(start).toBeEnabled();
  } finally {
    socket.close();
  }
});
