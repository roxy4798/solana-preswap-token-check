// Screenshot capture for the README (real app, live data — no mockups).
// Artifact generator, NOT part of the default e2e suite / CI (it overwrites
// screenshots/ and would double the live API calls from one IP — see
// playwright.config.ts). The same flows are asserted in check-flow.spec.ts.
// Run on demand: npm run screenshots
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
});

test("screenshot: home", async ({ page }) => {
  await expect(
    page.getByRole("heading", { name: /Pre-Swap Token Check/i }),
  ).toBeVisible();
  await page.screenshot({ path: "screenshots/01-home.png" });
});

test("screenshot: SOL safe", async ({ page }) => {
  await page
    .getByRole("button", { name: /Wrapped SOL — usually safe/i })
    .click();
  await expect(page.getByText(/\/ 100 risk/i)).toBeVisible({
    timeout: 120_000,
  });
  await page.waitForTimeout(1500);
  await page.screenshot({
    path: "screenshots/02-sol-safe.png",
    fullPage: true,
  });
});

test("screenshot: TWO dangerous", async ({ page }) => {
  await page
    .getByRole("button", { name: /TWO — brand-new, very risky/i })
    .click();
  await expect(page.getByText(/\/ 100 risk/i)).toBeVisible({
    timeout: 120_000,
  });
  await page.waitForTimeout(1500);
  await page.screenshot({
    path: "screenshots/03-two-dangerous.png",
    fullPage: true,
  });
});

test("screenshot: BONK full", async ({ page }) => {
  await page.getByRole("button", { name: /BONK — popular memecoin/i }).click();
  await expect(page.getByText(/\/ 100 risk/i)).toBeVisible({
    timeout: 120_000,
  });
  await expect(
    page.getByRole("heading", { name: /Price — last 30 days/i }),
  ).toBeVisible({ timeout: 120_000 });
  await page.waitForTimeout(2000);
  await page.screenshot({
    path: "screenshots/04-bonk-full.png",
    fullPage: true,
  });
});
