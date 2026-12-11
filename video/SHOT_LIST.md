# Shot list — Pre-Swap Token Check demo video (1080p, ≤3 min)

# All app footage is REAL screen capture of the running app with live data

# (Playwright video/screenshots against `npm run preview`).

# Motion graphics are limited to ffmpeg title/closing cards.

| #   | Time      | Visual                                                                                                                               | Audio (VO file)              |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| 1   | 0:00–0:06 | Title card (ffmpeg): "Pre-Swap Token Check" + "Know before you buy" + "Data by CoinGecko"                                            | S1 (first half) / music-free |
| 2   | 0:06–0:20 | Home screen, real app: input + example buttons; cursor pastes nothing, taps SOL example                                              | S1 (rest) + S2               |
| 3   | 0:20–0:55 | SOL verdict screen (real footage): BE CAREFUL verdict (43/100 — live data: top pool 15h old, top-10 holders 59.6%), checks scrolling | S3 + S4 + S5                 |
| 4   | 0:55–1:35 | TWO verdict screen (real footage): DANGEROUS verdict, red flags                                                                      | S6 + S7 + S8                 |
| 5   | 1:35–2:10 | BONK verdict screen (real footage): checks, 30-day chart, Jupiter panel, trades                                                      | S9 + S10                     |
| 6   | 2:10–2:30 | Closing card (ffmpeg): "One paste. One verdict. Before you buy." + repo URL + CoinGecko attribution                                  | S11 + S12 + S13              |

## Capture notes

- Viewport 1920×1080 for video (screenshots for README are 1280×900).
- Playwright `video: retain-on-failure` is NOT used; footage is captured with a
  dedicated script (`video/capture.mjs`) that drives the live app and records
  each segment as .webm, later assembled with ffmpeg.
- If live data is slow, the loading state is part of the footage (honest).
- Subtitles: burned in from `video/demo.srt` (generated from VO timings).
