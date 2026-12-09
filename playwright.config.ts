import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { env } from "node:process";
import { defineConfig, devices } from "@playwright/test";

const run = join(tmpdir(), `racehub-e2e-${randomUUID()}`);

export default defineConfig({
  testDir: "e2e",
  outputDir: join(run, "results"),
  retries: env.CI ? 1 : 0,
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  use: { viewport: { width: 1280, height: 800 }, trace: "retain-on-failure" },
  webServer: {
    command: "npm run build && npm start -- --port 0 --f1-port 0 --iracing-port 0 --rfactor2-port 0 --udp-host 127.0.0.1 --static-dir dist",
    env: {
      RACEHUB_DATA_DIR: join(run, "sessions"),
      RACEHUB_PORT: "8081",
      RACEHUB_MAX_ROWS: "500000",
      RACEHUB_MAX_BYTES: "134217728",
    },
    wait: { stdout: /RaceHub local server: http:\/\/127\.0\.0\.1:(?<racehub_e2e_port>\d+)/ },
    reuseExistingServer: false,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
