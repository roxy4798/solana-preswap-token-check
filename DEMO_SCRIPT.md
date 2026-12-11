# Demo script — Pre-Swap Token Check (≤ 3 minutes)

Target: a judge who has never used crypto. One screen, no jargon. All numbers live.

## 0:00–0:20 — The problem

> "Every day, new Solana tokens appear and people buy them from a link — then find out they can't sell, or the creator printed more tokens and crashed the price. This app answers one question BEFORE you buy: **is this token safe?**"

Show the home screen: one input, four example buttons.

## 0:20–1:00 — The safe case (live)

Click **"Wrapped SOL — usually safe"**.

- Verdict appears: **SAFE**, risk score low.
- Point at two checks: "No one can create new tokens" and "Plenty of money in the pool — you can usually buy and sell."
- Note the footer: "Data by CoinGecko, fetched seconds ago" — every number is live, nothing is made up.

## 1:00–1:50 — The dangerous case (live)

Click **"TWO — brand-new, very risky"**.

- Verdict flips to **DANGEROUS**, high risk score.
- Read the red flags out loud: pool created less than a day ago, tiny liquidity, top holders control most of the supply.
- Scroll to the Jupiter panel: "Jupiter has no swap route" or the swap price gap — "you may not even be able to sell this."
- Say it plainly: "The safest move is to walk away."

## 1:50–2:30 — The in-between case + proof of price

Click **"BONK — popular memecoin"**.

- Verdict: **BE CAREFUL** — some warning signs, not a scam verdict.
- Show the 30-day price chart (live OHLCV from CoinGecko) and the Jupiter comparison: "1 SOL buys about X BONK — the swap price matches the market price within Y%."
- Show recent trades: buys vs sells in the last hour.

## 2:30–3:00 — How it works + close

- "Everything comes live from the CoinGecko API — token, pools, trades, safety data. No API key needed to try it; with a key it uses the CoinGecko API directly."
- "Optional wallet connect only reads your balance — it never asks you to sign, and this app never swaps or moves money."
- "And the same check works as a Solana Blink — paste it in X or Discord and the verdict shows up there."
- Close: "One paste, one verdict, before you buy."

## If something goes wrong live

- If the API is slow: the loading state says "Fetching live data from CoinGecko…" — wait a few seconds.
- If it errors: the error box says exactly why ("rate-limited, wait a minute") — never show invented numbers. Fall back to the screenshots in `screenshots/` (all from the real app with live data).
