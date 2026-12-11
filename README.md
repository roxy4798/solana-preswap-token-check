# 🛡️ Pre-Swap Token Check

**Paste a Solana token address — get a plain-language verdict BEFORE you buy.**

Built for the **CoinGecko Long Tail hackathon — Consumer Apps track**. The jury lens for this track is _"could someone new to crypto use it without help?"_ — so the whole app is one screen, no jargon, and every check is explained in one plain sentence.

![Home screen](screenshots/01-home.png)
![Wrapped SOL — BE CAREFUL verdict on live data](screenshots/02-sol-safe.png)
![Risky example — TWO](screenshots/03-two-dangerous.png)
![BONK check with chart and Jupiter comparison](screenshots/04-bonk-full.png)

## What it does

1. You paste a Solana token (mint) address — or tap an example.
2. The app fetches **live** token, pool, trade and safety data from CoinGecko.
3. You get a verdict in seconds: **✅ SAFE / ⚠️ BE CAREFUL / 🛑 DANGEROUS**, a risk score out of 100, and 8 checks explained in plain language:
   - Pool liquidity — can you sell?
   - Pool age — how new is it?
   - Mint authority — can more tokens be printed?
   - Freeze authority — can your tokens be frozen?
   - Top-holder concentration — who controls the supply?
   - Sell pressure — are people rushing out?
   - 24h price move — pump or crash?
   - CoinGecko trust score (GT Score)
4. Extras on the same screen: a **30-day price chart**, a **Jupiter swap-price comparison** ("the swap price is X% above the market price"), recent trades on the biggest pool, and an **optional wallet connect** that tells you whether you already hold the token.

The app **never executes a swap and never moves funds**. It only gives information. The verdict is our own calculation from live data — it is not a CoinGecko rating and not financial advice.

## How CoinGecko API is used

CoinGecko data is the core of the product — every number on screen comes from it:

| What you see                                         | Endpoint (CoinGecko API)                                          |
| ---------------------------------------------------- | ----------------------------------------------------------------- |
| SOL price in the header                              | `GET /simple/price?ids=solana` (keyless, via the official SDK)    |
| Token name, symbol, price, market cap, volume        | `GET /onchain/networks/solana/tokens/{address}?include=top_pools` |
| Mint/freeze authority, GT Score, holder distribution | `GET /onchain/networks/solana/tokens/{address}/info`              |
| Recent trades on the top pool                        | `GET /onchain/networks/solana/pools/{pool}/trades`                |
| 30-day price chart                                   | `GET /onchain/networks/solana/pools/{pool}/ohlcv/day`             |

**Client:** the official TypeScript SDK [`@coingecko/coingecko-typescript`](https://github.com/coingecko/coingecko-typescript) (v9.1.0) is the primary client. With `VITE_COINGECKO_API_KEY` it uses the Demo API (`api.coingecko.com`, header `x-cg-demo-api-key`); with `VITE_COINGECKO_PRO_API_KEY` it uses the Pro API (`pro-api.coingecko.com`, header `x-cg-pro-api-key`).

**Keyless fallback (verified live 2026-12-10):** CoinGecko's onchain endpoints return `401` without a key. The official CoinGecko Agent Skill documents the same: _"Keyless can't call /onchain (it returns 401), so use https://api.geckoterminal.com/api/v2 with the same path minus /onchain instead."_ So without a key the app automatically uses the public **GeckoTerminal API** — CoinGecko's own onchain data service, the same dataset, no key required. The UI always shows which source served the data.

**Rate limits & caching:** all calls go through a serialized queue with a minimum 1.2s gap, and transient 429/5xx/network failures are retried with bounded backoff (5s/15s/30s, honouring `Retry-After`) — the keyless GeckoTerminal limit is only ~10 calls/min per IP, so a rate-limit window delays the verdict instead of failing it (`src/lib/rateLimit.ts`, unit-tested). TanStack Query caches each token for 60s. The free tier works fine; a key just raises the limits.

**Validation:** every API response is validated at runtime with Zod (`src/lib/coingecko.ts`) before anything is rendered. A response that fails validation is treated as an error — never displayed as numbers. **There is no mock or fake data anywhere in the app:** if the live services fail, the UI shows an honest error state.

### Risk score formula

Documented in `src/lib/score.ts` (and mirrored in `server/blink-server.mjs`). Risk points, higher = riskier, capped at 100:

| Check                                                                                           | Points |
| ----------------------------------------------------------------------------------------------- | ------ |
| Liquidity (top pool reserve): ≥$500k 0 · $100k–$500k 10 · $10k–$100k 20 · <$10k 30 · unknown 20 | 0–30   |
| Pool age: ≥180d 0 · 30–180d 5 · 7–30d 12 · 1–7d 20 · <1d 25 · unknown 10                        | 0–25   |
| Mint authority: revoked 0 · still active 25 · unknown 10                                        | 0–25   |
| Freeze authority: revoked 0 · still active 10 · unknown 5                                       | 0–10   |
| Top-10 holders: <20% 0 · 20–40% 10 · 40–60% 18 · >60% 25 · unknown 10                           | 0–25   |
| Sell pressure (last-hour sells): >65% 15 · 55–65% 8 · else 0                                    | 0–15   |
| 24h price move: \|chg\| ≥100% or ≤−50% 10 · 50–100% 5 · else 0                                  | 0–10   |
| GT Score: ≥70 0 · 50–70 5 · <50 10 · unknown 0                                                  | 0–10   |

Verdict: **0–29 SAFE · 30–59 BE CAREFUL · 60–100 DANGEROUS**. All figures used are fetched live for the token being checked.

## How Solana is used

- **Onchain data:** all token/pool/trade data is Solana mainnet onchain data via CoinGecko's onchain endpoints (network id `solana`).
- **Wallet connect (optional):** Solana wallet-adapter (Phantom, Solflare). Connecting is optional and read-only — the app calls `getParsedTokenAccountsByOwner` on the public Solana RPC to tell you whether you already hold the checked token. It never asks the wallet to sign anything.
- **Solana Actions / Blink (bonus):** the same check is available as a Solana Action at `GET/POST /api/actions/check` (`server/blink-server.mjs`, run with `npm run actions`). Paste its public URL into the Blinks Inspector at https://dial.to to use the check inside X/Discord. Status: implemented and tested locally with curl; not yet verified in the Inspector (needs a public URL — see `server/blink-server.mjs`).

## Setup

Requirements: Node.js 24, npm.

```bash
git clone https://github.com/roxy4798/solana-preswap-token-check.git
cd solana-preswap-token-check
npm ci
npm run dev        # develop at http://localhost:5173
```

The app works with **no keys at all**. To unlock more:

```bash
cp .env.example .env
# edit .env — see .env.example for all options
npm run build      # produces dist/
npm run preview    # serves the production build
```

### env.example

```env
# CoinGecko Demo API key (free) — enables /onchain directly via api.coingecko.com
# VITE_COINGECKO_API_KEY=
# CoinGecko Pro / Analyst key — uses pro-api.coingecko.com instead
# VITE_COINGECKO_PRO_API_KEY=
# Custom Solana RPC for the wallet holding check (default: public mainnet RPC)
# VITE_SOLANA_RPC_URL=
# Helius API key — enables the Helius DAS cross-check panel (optional)
# VITE_HELIUS_API_KEY=
# Vybe API key — enables an independent top-holders cross-check (optional)
# VITE_VYBE_API_KEY=
# Sentry DSN — enables error tracking (optional)
# VITE_SENTRY_DSN=
```

**Never commit a real key.** `.env` is git-ignored; the repo contains no secrets (verified with `grep` — see BUILD_REPORT.md).

> **Note for proxied/sandboxed environments:** in `npm run dev` the app routes CoinGecko/GeckoTerminal/Jupiter calls through a dev-server proxy (`/_gt`, `/_cg`, `/_jup` in `vite.config.ts`, honouring `HTTPS_PROXY`) because a browser launched inside some VMs cannot reach the internet directly. On a normal machine the proxy is a transparent pass-through. Production builds (`npm run build` + `npm run preview`) always call the APIs directly, SDK-first.

## Other data sources (supplements — CoinGecko stays primary)

- **Jupiter Quote API** (`lite-api.jup.ag/swap/v1/quote`, public, no key): what 1 SOL actually buys of the token right now, compared with the CoinGecko market price. Verified live 2026-12-10 (the old `quote-api.jup.ag` host is dead).
- **Helius DAS** (official `helius-sdk`, `createHelius` + `getAsset`): cross-checks name/symbol, supply, mint/freeze authority. Optional — only when `VITE_HELIUS_API_KEY` is set; the SDK is lazy-loaded so it stays out of the main bundle.
- **Vybe Network top-holders API** (optional, `VITE_VYBE_API_KEY`): independent top-10 holder share to cross-check CoinGecko's figure. Experimental — not live-verified without a key (see BUILD_REPORT.md); fails closed (hidden) on any mismatch.

## Skills & libraries used

| Skill / library                                                                   | What it is                                                | What it improved                                                                                                                                                               |
| --------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **CoinGecko Agent Skill** (`npx skills add coingecko/skills -g -y`, official)     | Teaches the agent to read live CoinGecko docs per request | Caught the keyless-`/onchain` 401 and the documented GeckoTerminal fallback — the core data architecture                                                                       |
| **CoinGecko MCP servers** (pro-api + docs MCP)                                    | Live docs/data via MCP                                    | Attempted; no MCP client in this VM, so the SDK + docs path was used instead (see BUILD_REPORT.md)                                                                             |
| **Official CoinGecko TypeScript SDK** `@coingecko/coingecko-typescript` 9.1.0     | Typed client for the CoinGecko API                        | Primary API client (Demo/Pro envs, retries, typed errors)                                                                                                                      |
| **Solana Agent Kit** (`sendaifun/solana-agent-kit`, reviewed)                     | Agent toolkit for Solana                                  | Adopted its wallet-adapter pattern for browser wallets; the full agent runtime (server-side keypair + LLM keys) was deliberately NOT bundled — wrong for a static consumer app |
| **Solana web3.js + wallet-adapter** `@solana/web3.js`, `@solana/wallet-adapter-*` | Solana RPC + wallet connect                               | Read-only holding check + Phantom/Solflare connect                                                                                                                             |
| **TanStack Query** `@tanstack/react-query` 5                                      | Server-state fetching/caching                             | All CoinGecko calls: 60s cache, dedupe, retry, loading/error states per panel                                                                                                  |
| **Zod**                                                                           | Runtime schema validation                                 | Every API response validated before render; no number ever shown unvalidated                                                                                                   |
| **Jupiter Quote API**                                                             | Public swap quotes                                        | "Swap price vs market price" comparison in the verdict                                                                                                                         |
| **Helius SDK** `helius-sdk` 5                                                     | DAS onchain data                                          | Independent mint/freeze/supply cross-check (optional)                                                                                                                          |
| **Vybe Network API**                                                              | Top-holders data                                          | Independent holder-concentration cross-check (optional)                                                                                                                        |
| **Lightweight Charts**                                                            | Financial charting                                        | 30-day candlestick chart from live OHLCV                                                                                                                                       |
| **Sentry** `@sentry/react`                                                        | Error tracking                                            | Crash/error reports when `VITE_SENTRY_DSN` is set; fully optional                                                                                                              |
| **Biome**                                                                         | Linter + formatter                                        | `npm run lint` — consistent code style                                                                                                                                         |
| **Vitest + Playwright**                                                           | Unit + E2E tests                                          | `npm test` (9 unit tests), `npm run test:e2e` (main flow vs live data)                                                                                                         |
| **Solana Actions / Blinks**                                                       | Actions spec + dial.to Inspector                          | Bonus Blink endpoint for the same check                                                                                                                                        |

### Deliberately NOT used (with reasons)

- **Agent frameworks (Mastra / LangGraph / ElizaOS / Vercel AI SDK):** the token check is deterministic — same live data must always give the same verdict. An LLM layer would add hallucination risk, needs an API key, and would slow the one-screen flow. No agent framework is bundled; the verdict is pure code over live data.
- **shadcn/ui:** the UI is intentionally hand-rolled minimal CSS (one screen, mobile-first). Pulling in a component system + Tailwind would have added setup risk for no jury-visible gain in this deadline.
- **Raydium / Meteora / Orca pool SDKs:** pool data (liquidity, age, volume, trades) already comes from CoinGecko/GeckoTerminal. Pool SDKs would duplicate that data via extra RPC calls without changing any verdict input.
- **Squads Protocol:** no treasury/multisig angle in this product.
- **Birdeye / Dune:** evaluated as extra cross-checks; not added — each needs a key the demo doesn't have, and the keyless path must stay complete.

## Tests

```bash
npm test         # Vitest unit tests (risk score, address validation, Jupiter math, 429 backoff) — 9 tests
npm run test:e2e # Playwright: home page, BONK verdict + checks + chart panel, TWO verdict, Wrapped SOL verdict, invalid-address error (live data, no mocks)
npm run lint     # Biome check
npm run screenshots # regenerate screenshots/ from the real app with live data (on demand, not CI)
```

CI runs lint, unit tests, build and the e2e suite on every push (`.github/workflows/ci.yml`). Screenshot capture is intentionally not in CI: it is an artifact generator that overwrites `screenshots/`, and running it alongside the tests doubled the live API calls from one runner IP past the keyless ~10 calls/min limit (HTTP 429). Every flow it captures is asserted in `e2e/check-flow.spec.ts`.

## Screenshots

All screenshots are from the real app running with live data (see `screenshots/`):

1. `01-home.png` — home screen, one input, examples.
2. `02-sol-safe.png` — Wrapped SOL: **BE CAREFUL 43/100** on the live data at capture time (top pool was 15h old, top-10 holders 59.6% — the app reports what the data says, not the label).
3. `03-two-dangerous.png` — TWO (brand-new token): DANGEROUS verdict.
4. `04-bonk-full.png` — BONK: checks, 30-day chart, Jupiter comparison, recent trades.

## Demo (≤ 3 min)

See [DEMO_SCRIPT.md](DEMO_SCRIPT.md) — problem → live data → verdict → proof. Video: `video/demo.mp4` (1080p, real app footage + voiceover + burned-in subtitles; script `video/VOICEOVER_SCRIPT.md`, subtitles `video/demo.srt`, shot list `video/SHOT_LIST.md`).

## Attribution

Data by [CoinGecko](https://www.coingecko.com/en/api). Token, pool, trade and safety data come live from the CoinGecko API (GeckoTerminal onchain data when no API key is configured). The risk score and verdict are computed by this app, not by CoinGecko, and are not financial advice.
