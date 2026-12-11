import { defineConfig, devices } from "@playwright/test";

// Tests run against the Vite DEV server (not preview): the data layer routes
// API calls through the dev-server proxy in DEV mode (see vite.config.ts),
// because a browser launched inside this VM cannot reach the public
// internet directly. Production builds call the APIs directly.
export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 60_000 },
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: "http://localhost:4191",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: "chromium" },
    },
  ],
  webServer: {
    command: "npm run dev -- --port 4191 --strictPort --host 127.0.0.1",
    url: "http://127.0.0.1:4191",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
