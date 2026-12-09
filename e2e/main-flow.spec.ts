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
  await page.getByRole("button", { name: "Start recording", exact: true }).click();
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

async function record(page: Page, origin: string, year: 2024 | 2025, scope: string, drivers: number) {
  const stop = await startReplay(page, origin, year, scope, drivers);
  await stop.click();
  await expect(page.getByRole("button", { name: "Show in Sessions" })).toBeVisible();
}

test("record F1 fixtures and draw a saved lap in Analyse", async ({ page }) => {
  const origin = `http://127.0.0.1:${env.RACEHUB_E2E_PORT}`;
  await page.goto(origin);
  await page.getByRole("link", { name: "Live", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Live", level: 1 })).toBeVisible();

  await test.step("Record F1 24 through Live", async () => {
    await record(page, origin, 2024, "Your car only", 1);
  });
  await test.step("Record F1 25 through Live", async () => {
    await record(page, origin, 2025, "All drivers", 7);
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
  await dashboard.getByRole("button", { name: "Reset view", exact: true }).click();
  await dashboard.getByRole("button", { name: "Reset dashboard", exact: true }).click();
  await expect(widget("Weather")).toHaveCount(0);

  const [fileChooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    dashboard.getByRole("button", { name: "Load view", exact: true }).click(),
  ]);
  await fileChooser.setFiles({ name, mimeType: "application/json", buffer });
  await expect(widget("Weather")).toBeVisible();
  await expect(value).toHaveAttribute("style", layout ?? "");
  await expect(widget("Weather").getByText("Not received", { exact: true }).first()).toBeVisible();

  await startReplay(page, origin, 2024, "Your car only", 1, "recorded");
  await expect(value.getByText("0.0 km/h", { exact: true })).toBeVisible();
  const speed = line.getByRole("img", { name: "Speed over the last 60 seconds" }).locator("circle").first();
  await expect(speed).toBeVisible();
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

  await widget("Recorder").getByRole("button", { name: "Stop and save from dashboard", exact: true }).click();
  await expect(page.getByRole("button", { name: "Show in Sessions" })).toBeVisible();
});
