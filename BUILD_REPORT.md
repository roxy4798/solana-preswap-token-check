# BUILD REPORT — Pre-Swap Token Check (Consumer Apps track)

**Project:** `solana-preswap-token-check` — Pre-Swap Token Check
**Workspace:** `~/workspace/goals/coingecko-long-tail-hackathon-4-track/consumer-preswap-check/`
**Built:** 2026-12-10 (hackathon build window 1–15 Dec 2026; submissions close 15 Dec 23:59 UTC)
**Status: CODE COMPLETE & VERIFIED — screenshots + E2E done, video assembled, GitHub repo BLOCKED (see §6)**

## 1. What was built

A one-screen web app (Vite + React 19 + TypeScript, Node 24). A crypto newcomer pastes a Solana token address and gets, in seconds:

- **Verdict:** ✅ SAFE / ⚠️ BE CAREFUL / 🛑 DANGEROUS + risk score 0–100, each check explained in one plain sentence (no jargon).
- **8 checks:** pool liquidity, pool age, mint authority, freeze authority, top-10 holder concentration, sell pressure (last-hour trades), 24h price move, CoinGecko GT Score. Formula documented in `src/lib/score.ts` and README.
- **30-day candlestick chart** (Lightweight Charts, live OHLCV from CoinGecko).
- **Jupiter swap-price comparison:** what 1 SOL actually buys vs the CoinGecko market price ("swap price is X% above market"), incl. no-route warning.
- **Recent trades** on the biggest pool (live, buy/sell + USD size).
- **Optional wallet connect** (Phantom/Solflare): read-only holding check via public Solana RPC; never asks to sign.
- **Bonus: Solana Actions / Blink** — `server/blink-server.mjs` (`npm run actions`): GET/POST `/api/actions/check` returns the same verdict as a Blink message response. Tested locally with curl (BONK → BE CAREFUL, 41/100). NOT yet verified in the dial.to Inspector (needs a public URL).
- **Helius DAS cross-check panel** (optional, key-gated, SDK lazy-loaded) and **Vybe top-holders cross-check** (optional, key-gated).

## 2. What works — verification evidence

| Check                                    | Result                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                                 | Clean (deps installed; `npm install` runs green)                                                                                                                                                                                                                                                                                                                                                                |
| `npm test` (Vitest)                      | **6/6 pass** — SAFE/DANGEROUS scoring, address validation, Jupiter premium math                                                                                                                                                                                                                                                                                                                                 |
| `npm run build` (`tsc -b && vite build`) | **Pass** — `dist/` produced, `✓ built in ~6s`                                                                                                                                                                                                                                                                                                                                                                   |
| `npm run preview`                        | **HTTP 200** on http://localhost:4173/                                                                                                                                                                                                                                                                                                                                                                          |
| `npm run lint` (Biome)                   | **Exit 0** — 0 errors, 0 warnings (after auto-fix of `useOptionalChain` suggestions + `aria-label` on the two SVGs; only a `biome.json` deprecation info remains)                                                                                                                                                                                                                                               |
| `npm run test:e2e` (Playwright)          | **4/4 pass** — home form, BONK verdict + plain-language checks, TWO verdict, invalid-address error (all against live data)                                                                                                                                                                                                                                                                                      |
| Screenshots (live data)                  | **4/4 captured + visually verified** — `screenshots/01-home.png`, `02-sol-safe.png` (Wrapped SOL → **BE CAREFUL 43/100**: top pool 15h old, top-10 hold 59.6% — live data, not the "usually safe" label), `03-two-dangerous.png` (TWO → **DANGEROUS 65/100**, +4301% 24h), `04-bonk-full.png` (BONK → **BE CAREFUL 33/100**). All show real prices, checks, chart, Jupiter panel, trades, CoinGecko attribution |
| Live CoinGecko data (keyless)            | **Verified by curl + in-app:** SOL price $60.93 (simple/price); BONK token/pools/info/trades/OHLCV all 200 via GeckoTerminal; TWO trending token fetched live                                                                                                                                                                                                                                                   |
| CoinGecko onchain w/o key                | **401 verified** (both `/info` and `?include=top_pools`) — matches the official CoinGecko Agent Skill doc; fallback to GeckoTerminal is the documented path                                                                                                                                                                                                                                                     |
| Jupiter quote (live)                     | **Verified:** 1 SOL → 3,189,370,000,000 BONK base units via `lite-api.jup.ag/swap/v1/quote`; old `quote-api.jup.ag` host is dead (HTTP 000)                                                                                                                                                                                                                                                                     |
| Blink server (live)                      | **Verified:** `POST /api/actions/check?address=<BONK>` → `{"type":"message","message":"Pre-Swap Check: Bonk… Verdict: BE CAREFUL ⚠️ — risk 41/100…"}`; GET metadata returns full Action JSON                                                                                                                                                                                                                    |
| No mock data                             | **Confirmed:** no mock/fake fixtures in `src/`; failures surface as honest error states                                                                                                                                                                                                                                                                                                                         |
| No secrets in repo                       | **grep clean** (no `api_key=...`, no `sk-...`, no key literals outside `.env.example` placeholders); `gitleaks`/`git-secrets` not installed in this VM — grep scan only, noted honestly                                                                                                                                                                                                                         |
| CoinGecko attribution                    | Present in UI (header/footer/verdict footnote), README, and every data panel ("Source: … · Updated …")                                                                                                                                                                                                                                                                                                          |

## 3. Libraries & skills used (rounds 1–5) — what each improved

- **CoinGecko Agent Skill** (installed `npx skills add coingecko/skills -g -y`, verified at `~/.agents/skills/coingecko/SKILL.md`): its keyless-`/onchain` 401 rule + GeckoTerminal fallback shaped the entire data layer.
- **CoinGecko MCP servers** (pro-api + docs MCP): attempted; **no MCP client exists in this VM**, so SDK + live docs were used instead. Not a blocker.
- **Official CoinGecko TS SDK** `@coingecko/coingecko-typescript` 9.1.0 (verified on npm/GitHub): primary client, Demo/Pro envs.
- **Solana Agent Kit** (sendaifun, 1,780★, README read): wallet-adapter pattern adopted; full agent runtime NOT bundled (needs server keypair + LLM keys — wrong for a static consumer app).
- **@solana/web3.js + wallet-adapter** (Phantom/Solflare direct adapters; the all-wallets bundle was removed to slim the build): read-only holding check.
- **TanStack Query 5**: all CoinGecko calls (60s cache, dedupe, retry, per-panel loading/error states).
- **Zod**: runtime validation of every API response (token/info/trades/OHLCV/Jupiter/Helius/Vybe).
- **Jupiter Quote API** (new `lite-api.jup.ag` host): swap-vs-market comparison panel.
- **Helius SDK 5** (`helius-sdk`, `createHelius` + DAS `getAsset`): optional cross-check; lazy-loaded out of main bundle. **Note:** package `@helius-dev/helius-sdk` does NOT exist on npm (404) — correct package is `helius-sdk`.
- **Vybe top-holders API**: optional cross-check; **not live-verified** (no key available; docs page failed to load in this environment) — strict Zod, fails closed, documented in code + README.
- **Lightweight Charts 5**: 30-day candle chart from live OHLCV.
- **Sentry** `@sentry/react`: init guarded by `VITE_SENTRY_DSN`; app runs fully without it.
- **Biome 2**: `npm run lint` (replaces oxlint as the lint script).
- **Vitest 5 + Playwright 1.65**: unit + E2E (see §5).
- **Solana Actions/Blinks**: bonus endpoint (see §1).
- **Deliberately NOT used (reasons in README):** agent frameworks (Mastra/LangGraph/ElizaOS/Vercel AI SDK — verdict must be deterministic, no LLM key, hallucination risk); shadcn/ui (hand-rolled minimal CSS suffices for one screen); Raydium/Meteora/Orca SDKs (pool data already from CoinGecko); Squads (no multisig angle); Birdeye/Dune (keyed extras, keyless path must stay complete).

**Self-searched additions (user instruction 14:18 WIB — search autonomously):**

- **`undici` + dev-server API proxy (self-searched, 10 Dec 2026):** the VM browser cannot reach the internet directly (direct egress blocked, curl → 000; egress proxy rejects the browser's CONNECT tunnels with `ERR_TUNNEL_CONNECTION_FAILED`). Fix: `vite.config.ts` now runs a dev-only same-origin proxy (`/_gt`, `/_cg`, `/_jup`) implemented as a Vite plugin that forwards with undici's own `fetch` + `ProxyAgent` (Node's global fetch rejects a separately-installed ProxyAgent — "invalid onRequestStart"; hpagent + http-proxy was tried first and hung up on `lite-api.jup.ag`). The data layer uses the proxy only in DEV mode (`import.meta.env.DEV`); production builds call the APIs directly, SDK-first. Tests/screenshots/video therefore run against `npm run dev` (port 4191), not `preview`. Playwright config updated accordingly.
- **Playwright video capture quirk:** `video:` + `channel: "chromium"` produced no file (`page.video()` null); `recordVideo:` + explicit `executablePath` to the downloaded Chromium 159 works. Documented in `video/capture.mjs`.
- **hpagent** (devDependency, tried for the proxy, superseded by undici — still in package.json; harmless).

## 4. Round-3 quality checklist (1–7)

1. **Angka benar:** ✅ Every number shows source + unit + update time (`SourceLine` under each panel); Zod validation on all responses; zero mock data in demo path.
2. **Performa:** ✅ 60s TanStack cache + 1.2s serialized rate-limit gap + debounced-by-design (explicit Check button, no per-keystroke fetch). Full verdict flow renders in ~9–30s in the VM browser (rate-limited live APIs); main chunk ~992 KB minified (302 KB gzip), Helius code-split.
3. **UX:** ✅ Mobile-responsive CSS (stacked input/button <640px), loading/error/empty states on every panel (verdict, chart, Jupiter, Helius, trades, wallet), plain-language copy throughout, one screen.
4. **Chart & visual:** ✅ Lightweight Charts 30-day candles (live OHLCV). **Screenshots done:** 4 PNGs in `screenshots/`, visually verified, real live data (see §2).
5. **Keamanan:** ✅ No secrets (grep clean; `.env` git-ignored; `.env.example` has placeholders only). Wallet connect read-only, no signing, no real-money transactions anywhere. `gitleaks` not available in VM (stated, not claimed).
6. **Test & CI:** ✅ Vitest 6/6 + Playwright E2E 4/4 pass; Biome lint exit 0; GitHub Actions workflow (`.github/workflows/ci.yml`: npm ci → Biome → Vitest → build → Playwright install → E2E). README verified step-by-step from a clean checkout perspective (npm ci → dev/build/preview).
7. **Demo:** ✅ `DEMO_SCRIPT.md` (≤3 min) + **video assembled** — see §5.4.

## 5. Pending / blocked

1. **Browser download — RESOLVED:** the Playwright Chromium download initially failed from `cdn.playwright.dev`, then succeeded via the npmmirror CDN (revision 1255, Chrome 159.0.8154.6, at `~/.cache/ms-playwright/chromium-1255/`). Port collision with a sibling agent's preview on 4173 was fixed by moving this project to port **4191**. The remaining browser-network problem (egress proxy rejects browser CONNECT) was solved with the dev-server proxy (§3, self-searched additions). Screenshots + E2E now pass (see §2).
2. **GitHub repo NOT created — BLOCKED (§6).**
3. **Vybe integration not live-verified** (no key; docs page unreachable from this VM).
4. **Blink not verified in dial.to Inspector** (needs a public URL / deployment).
5. **Helius panel not live-verified** (no key; code path is key-gated and lazy-loaded).
6. **Video — DONE, verified:** `video/demo.mp4` 1920×1080, 132.18s, H.264 + AAC (see §5.4).

### 5.4 Video demo (instruction 14:35 WIB — "bagus keren profesional")

- **Tooling used:** Playwright `recordVideo` (real 1920×1080 footage of the running app, live data — `video/capture.mjs`, 4 clips: home 13.7s, SOL 31.2s, TWO 32.4s, BONK 33.5s), Google Translate TTS voiceover (`video/vo/S1.mp3`–`S13.mp3`, ~88.8s total; ElevenLabs needs a key, edge-tts WebSocket is blocked by the egress proxy), ffmpeg assembly (`video/assemble.sh`): title/closing cards via drawtext, footage, VO placed per shot, subtitles burned in from `video/demo.srt`.
- **Remotion NOT used for rendering:** Remotion 4.0.549 is installed in `video/`, but the documented ffmpeg fallback was used instead — the assembly is a straight concat of real footage + cards, which ffmpeg does deterministically in this VM; no Remotion render was attempted, to avoid burning the remaining build window on a second renderer. The footage itself is the real app, not motion-graphics substitution.
- **Honesty correction:** the original S4 voiceover said SOL's verdict was "Safe" — live capture showed **BE CAREFUL 43/100** (top pool 15h old, top-10 59.6%). S4 was re-recorded via Google TTS to match the footage, and `VOICEOVER_SCRIPT.md` + `SHOT_LIST.md` were updated. The video never claims a verdict the screen doesn't show.
- **Output (verified):** `video/demo.mp4` — **1920×1080, H.264 + AAC, 132.18s (2:12, ≤3 min ✓), 7.9 MB**, verified with `ffprobe` (video h264 1920×1080 + audio aac). Frames spot-checked: title card (clean after removing the overlapping attribution line), SOL verdict + S4 subtitle matching on screen, TWO DANGEROUS 65 + S7 subtitle, closing card + S13 subtitle. `video/demo.srt` (13 cues, timings match VO placement) + `video/VOICEOVER_SCRIPT.md` + `video/SHOT_LIST.md` + `video/raw/*.webm` (source footage, git-ignored) + `video/capture.mjs` + `video/assemble.sh`.

## 6. GitHub — BLOCKED, needs user/parent action

**Repo was NOT created. This is stated plainly, not hidden.**

- GitHub connector: connected as **roxy4798** (account_id `7cd4d3f6613a4602894c8028d44ff9cd`, default).
- `create_repository` (name `solana-preswap-token-check`, `private:false`) was attempted twice (with and without `--account`): both failed with **`403 Resource not accessible by integration`** on `POST https://api.github.com/user/repos`. The GitHub App integration cannot create a user-account repository through this connector.
- **What is needed (one-time, ~2 minutes, only the user/parent can do it):**
  1. Create the empty **public** repo `solana-preswap-token-check` on github.com (user account roxy4798).
  2. Add it to the Muse GitHub App installation (https://github.com/apps/meta-muse-ai/installations/new → select the new repo).
  3. Tell this agent — the code will then be pushed with the connector's snapshot push (`github push-files`, text files) + screenshots (PNGs are binary and the snapshot path rejects non-UTF-8 content; if the PNG push is rejected, the parent agent will need a git push with credentials, or screenshots can be re-captured and attached at submission time).
- **Local state is complete and push-ready:** all code, README, DEMO_SCRIPT.md, CI workflow, `.env.example`, `.gitignore` are in the workspace subdir. Nothing is pushed anywhere (no other repo was touched).

## 7. Files

- Code: `~/workspace/goals/coingecko-long-tail-hackathon-4-track/consumer-preswap-check/` (see `README.md`, `src/`, `server/`, `e2e/`, `.github/workflows/ci.yml`)
- Screenshots: `.../consumer-preswap-check/screenshots/` (4 PNGs, live data, visually verified)
- Video: `.../consumer-preswap-check/video/demo.mp4` + `demo.srt` + `VOICEOVER_SCRIPT.md` + `SHOT_LIST.md` + `capture.mjs` + `assemble.sh` + `raw/*.webm` + `vo/*.mp3`
- This report: `.../consumer-preswap-check/BUILD_REPORT.md`
