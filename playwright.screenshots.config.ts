import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// README screenshot capture only (npm run screenshots) — kept out of the
// default e2e suite / CI; see the note in playwright.config.ts. Same dev
// server, browser and timeouts as the tests, just the capture spec.
export default defineConfig({
  ...base,
  testIgnore: [],
  testMatch: /screenshots\.spec\.ts/,
});
