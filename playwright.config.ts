import { defineConfig, devices } from "@playwright/test";

// Local: starts `next dev` and the specs answer /api/* from the contract fixture (page.route).
// Deployed: E2E_BASE_URL=https://... npx playwright test  -> real API, no route mocks.
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3100";

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts", // keeps vitest from picking these up
  timeout: 60_000,
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npx next dev -p 3100", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
