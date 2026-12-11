// E2E: the main user flow against the real app + live CoinGecko data.
// Run: npm run test:e2e (needs network; no mocks, no fixtures).
//
// Live verdicts get 120s, not because the app is slow (a healthy check
// takes seconds) but because the keyless GeckoTerminal limit is ~10
// calls/min per IP and the data layer now waits out a 429 window with
// bounded backoff (up to ~50s per call, src/lib/rateLimit.ts). The old
// 45s assertion timed out in CI whenever the runner IP was rate-limited,
// even though the same check succeeds. Nothing is skipped or softened:
// every test still requires a real verdict from live data.
import { expect, test } from "@playwright/test";

const LIVE_VERDICT_MS = 120_000;

test("home page renders the check form", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Pre-Swap Token Check/i }),
  ).toBeVisible();
  await expect(page.getByLabel(/Solana token address/i)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Check this token/i }),
  ).toBeVisible();
});

test("BONK example produces a verdict with plain-language checks", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /BONK — popular memecoin/i }).click();
  await expect(page.getByText(/risk$/i).first()).toBeVisible({
    timeout: LIVE_VERDICT_MS,
  });
  await expect(
    page.getByRole("heading", { name: /The checks, in plain language/i }),
  ).toBeVisible();
  await expect(
    page.getByText(/Pool liquidity — can you sell\?/i),
  ).toBeVisible();
  // The chart panel the README screenshot captures — asserted here so
  // moving screenshot capture out of CI loses no coverage.
  await expect(
    page.getByRole("heading", { name: /Price — last 30 days/i }),
  ).toBeVisible();
  await expect(page.getByText(/Data by CoinGecko/i).first()).toBeVisible();
});

test("TWO example (brand-new token) produces a verdict", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: /TWO — brand-new, very risky/i })
    .click();
  await expect(page.getByText(/\/ 100 risk/i)).toBeVisible({
    timeout: LIVE_VERDICT_MS,
  });
});

test("Wrapped SOL example produces a verdict", async ({ page }) => {
  // Previously only exercised by the screenshot capture; kept as a real
  // test now that capture runs on demand (npm run screenshots).
  await page.goto("/");
  await page
    .getByRole("button", { name: /Wrapped SOL — usually safe/i })
    .click();
  await expect(page.getByText(/\/ 100 risk/i)).toBeVisible({
    timeout: LIVE_VERDICT_MS,
  });
});

test("invalid address shows a helpful error, not a crash", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/Solana token address/i).fill("hello");
  await expect(
    page.getByText(/does not look like a Solana token address/i),
  ).toBeVisible();
});
