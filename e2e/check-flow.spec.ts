// E2E: the main user flow against the real preview build + live CoinGecko data.
// Run: npm run build && npm run test:e2e (needs network; no mocks).
import { expect, test } from "@playwright/test";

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
    timeout: 45_000,
  });
  await expect(
    page.getByRole("heading", { name: /The checks, in plain language/i }),
  ).toBeVisible();
  await expect(
    page.getByText(/Pool liquidity — can you sell\?/i),
  ).toBeVisible();
  await expect(page.getByText(/Data by CoinGecko/i).first()).toBeVisible();
});

test("TWO example (brand-new token) produces a verdict", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: /TWO — brand-new, very risky/i })
    .click();
  await expect(page.getByText(/\/ 100 risk/i)).toBeVisible({ timeout: 45_000 });
});

test("invalid address shows a helpful error, not a crash", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/Solana token address/i).fill("hello");
  await expect(
    page.getByText(/does not look like a Solana token address/i),
  ).toBeVisible();
});
