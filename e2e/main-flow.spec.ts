import { env } from "node:process";
import { expect, test, type Page } from "@playwright/test";
import { replay } from "./replay";

async function record(page: Page, origin: string, year: 2024 | 2025, scope: string, drivers: number) {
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
  await replay(year, ports.f1);
  await expect.poll(async () => {
    const response = await page.request.get(statusUrl);
    return (await response.json()).sampleCount;
  }).toBeGreaterThanOrEqual(6);
  await expect(page.getByRole("heading", { name: `Drivers (${drivers})`, exact: true })).toBeVisible();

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
