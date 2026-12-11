// Capture real app footage for the demo video (1080p).
// Drives the live dev app (http://127.0.0.1:4191) with Playwright and records
// one .webm per segment. No mocks — every frame is the real app + live data.
// Run: node video/capture.mjs  (dev server must be running on 4191)

import fs from "node:fs";
import { chromium } from "playwright-core";

const BASE = "http://127.0.0.1:4191/";
const OUT = new URL("./raw/", import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function scrollThrough(page, steps = 6, pauseMs = 2200) {
  const height = await page.evaluate(() => document.body.scrollHeight);
  for (let i = 1; i <= steps; i++) {
    await page.evaluate(
      (y) => window.scrollTo({ top: y, behavior: "smooth" }),
      (height / steps) * i,
    );
    await sleep(pauseMs);
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await sleep(1500);
}

const CHROME_EXE = `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;

async function tokenClip(browser, name, buttonName, verdictPattern) {
  const ctx = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    // NOTE: `recordVideo` (not `video`) + executablePath is what actually
    // records with this Chromium build; `video` + channel produced no file.
    recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } },
  });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await sleep(3500); // header SOL price loads
  await page.getByRole("button", { name: buttonName }).click();
  await page.getByText(verdictPattern).waitFor({ timeout: 90000 });
  await sleep(4000); // chart + Jupiter settle
  await scrollThrough(page);
  await sleep(2000);
  await ctx.close();
  console.log("captured", name);
}

async function homeClip(browser) {
  const ctx = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } },
  });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await sleep(5000);
  await page.getByRole("button", { name: /Wrapped SOL/i }).hover();
  await sleep(1500);
  await page.getByRole("button", { name: /Wrapped SOL/i }).click();
  await sleep(4000); // loading state is honest footage
  await ctx.close();
  console.log("captured home");
}

const browser = await chromium.launch({
  executablePath: CHROME_EXE,
  args: ["--no-sandbox"],
});
await homeClip(browser);
await tokenClip(browser, "sol", /Wrapped SOL/i, /\/ 100 risk/i);
await tokenClip(browser, "two", /TWO — brand-new, very risky/i, /\/ 100 risk/i);
await tokenClip(browser, "bonk", /BONK — popular memecoin/i, /\/ 100 risk/i);
await browser.close();
console.log("done. files in", OUT);
