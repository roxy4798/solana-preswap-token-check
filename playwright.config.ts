import { defineConfig, devices } from "@playwright/test";

// Tests run against the Vite DEV server (not preview): the data layer routes
// API calls through the dev-server proxy in DEV mode (see vite.config.ts),
// because a browser launched inside this VM cannot reach the public
// internet directly. Production builds call the APIs directly.
//
// e2e/screenshots.spec.ts is deliberately NOT part of the default suite:
// it is an artifact generator for the README (it overwrites screenshots/),
// not a test — every flow it captures (home, BONK incl. the chart panel,
// TWO, Wrapped SOL) is asserted in e2e/check-flow.spec.ts. Running both in
// CI meant five live token checks in under a minute from one runner IP,
// against a keyless GeckoTerminal limit of ~10 calls/min (each check is
// 3-4 calls), so later checks hit HTTP 429 and the job failed even though
// the app was fine. Regenerate the screenshots explicitly, on demand:
//   npm run screenshots
export default defineConfig({
  testDir: "./e2e",
  testIgnore: /screenshots\.spec\.ts/,
  // Generous because the data layer now waits out a 429 rate-limit window
  // with bounded backoff (up to ~50s per call, see src/lib/rateLimit.ts)
  // instead of failing; a healthy live check still finishes in seconds.
  timeout: 180_000,
  expect: { timeout: 60_000 },
  fullyParallel: false,
  workers: 1,
  use: {
    // 127.0.0.1, not localhost: the dev server binds 127.0.0.1 only, and
    // "localhost" can resolve to ::1 first on CI runners.
    baseURL: "http://127.0.0.1:4191",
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
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
