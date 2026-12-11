// Risk scoring for the Pre-Swap Token Check.
//
// The score is OUR calculation, not a CoinGecko field (per the Long Tail Builder
// Kit rules). It is computed only from live data actually fetched for the token.
// Formula (risk points, higher = riskier, capped at 100):
//
//   Liquidity (top pool reserve in USD):  >=$500k 0 | $100k–$500k 10 |
//     $10k–$100k 20 | <$10k 30 | unknown 20
//   Pool age: >=180d 0 | 30–180d 5 | 7–30d 12 | 1–7d 20 | <1d 25 | unknown 10
//   Mint authority: revoked 0 | still active 25 | unknown 10
//   Freeze authority: revoked 0 | still active 10 | unknown 5
//   Top-10 holders share: <20% 0 | 20–40% 10 | 40–60% 18 | >60% 25 | unknown 10
//   Sell pressure (share of sells in last-hour trades on the top pool):
//     >65% sells 15 | 55–65% 8 | otherwise 0
//   24h price move: |change| >= 100% or <= -50%: 10 | 50–100%: 5 | otherwise 0
//   CoinGecko GT Score (CoinGecko's own 0–100 trust score): >=70: 0 |
//     50–70: 5 | <50: 10 | unknown 0
//
// Verdict: 0–29 SAFE · 30–59 CAUTION · 60–100 DANGEROUS.

import type { CheckResult, ScoreResult, TokenReport, Verdict } from "./types";

function ageDays(iso: string | null): number | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms) || ms < 0) return null;
  return ms / 86_400_000;
}

function fmtUsd(n: number | null): string {
  if (n === null || Number.isNaN(n)) return "unknown";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}k`;
  return `$${n.toFixed(0)}`;
}

function fmtAge(iso: string | null): string {
  const d = ageDays(iso);
  if (d === null) return "unknown age";
  if (d < 1) return `${Math.max(1, Math.round(d * 24))} hours old`;
  if (d < 30) return `${Math.round(d)} days old`;
  if (d < 365) return `${(d / 30).toFixed(1)} months old`;
  return `${(d / 365).toFixed(1)} years old`;
}

export function scoreToken(r: TokenReport): ScoreResult {
  const checks: CheckResult[] = [];
  const pool = r.topPool;
  const info = r.info;

  // 1. Liquidity
  const liq = pool?.reserveUsd ?? null;
  let liqPts = 20;
  let liqStatus: CheckResult["status"] = "unknown";
  let liqPlain =
    "We could not see how much money is in the trading pool, so we cannot tell how easy it is to sell.";
  if (liq !== null) {
    if (liq >= 500_000) {
      liqPts = 0;
      liqStatus = "good";
      liqPlain =
        "Plenty of money in the pool — you can usually buy and sell without the price jumping around.";
    } else if (liq >= 100_000) {
      liqPts = 10;
      liqStatus = "warn";
      liqPlain =
        "Some money in the pool, but not a lot — big buys or sells can move the price.";
    } else if (liq >= 10_000) {
      liqPts = 20;
      liqStatus = "bad";
      liqPlain =
        "Very little money in the pool — even a small sell can crash the price, and you may struggle to sell at all.";
    } else {
      liqPts = 30;
      liqStatus = "bad";
      liqPlain =
        "Almost no money in the pool — this is very hard to sell, and the price can collapse on a single trade.";
    }
  }
  checks.push({
    id: "liquidity",
    title: "Pool liquidity — can you sell?",
    status: liqStatus,
    plain: liqPlain,
    detail:
      liq === null
        ? "Top pool reserve unknown"
        : `Top pool holds ${fmtUsd(liq)}`,
    points: liqPts,
  });

  // 2. Pool age
  const age = ageDays(pool?.createdAt ?? null);
  let agePts = 10;
  let ageStatus: CheckResult["status"] = "unknown";
  let agePlain = "We could not tell when this trading pool was created.";
  if (age !== null) {
    if (age >= 180) {
      agePts = 0;
      ageStatus = "good";
      agePlain =
        "This pool has been around for a long time — it has survived market ups and downs.";
    } else if (age >= 30) {
      agePts = 5;
      ageStatus = "good";
      agePlain =
        "This pool is a few months old — still young, but it has some history.";
    } else if (age >= 7) {
      agePts = 12;
      ageStatus = "warn";
      agePlain =
        "This pool is only weeks old — new pools are where most scams appear.";
    } else if (age >= 1) {
      agePts = 20;
      ageStatus = "bad";
      agePlain =
        "This pool is only days old — brand-new pools are the riskiest place to put money.";
    } else {
      agePts = 25;
      ageStatus = "bad";
      agePlain =
        "This pool was created less than a day ago — treat it as extremely risky.";
    }
  }
  checks.push({
    id: "age",
    title: "Pool age — how new is it?",
    status: ageStatus,
    plain: agePlain,
    detail: `Top pool created ${pool?.createdAt ? new Date(pool.createdAt).toLocaleDateString() : "unknown"} (${fmtAge(pool?.createdAt ?? null)})`,
    points: agePts,
  });

  // 3. Mint authority
  const mint = info?.mintAuthority ?? null;
  let mintPts = 10;
  let mintStatus: CheckResult["status"] = "unknown";
  let mintPlain = "We could not tell whether new tokens can still be created.";
  if (mint === "no" || mint === "") {
    mintPts = 0;
    mintStatus = "good";
    mintPlain =
      "No one can create new tokens — your share cannot be diluted by printing more.";
  } else if (mint !== null) {
    mintPts = 25;
    mintStatus = "bad";
    mintPlain =
      "Someone can still create unlimited new tokens — they could flood the market and make your tokens nearly worthless.";
  }
  checks.push({
    id: "mint",
    title: "Mint authority — can more tokens be printed?",
    status: mintStatus,
    plain: mintPlain,
    detail:
      mint === null
        ? "Mint authority unknown"
        : mint === "no"
          ? "Mint authority revoked"
          : `Mint authority still active (${mint.slice(0, 8)}…)`,
    points: mintPts,
  });

  // 4. Freeze authority
  const freeze = info?.freezeAuthority ?? null;
  let freezePts = 5;
  let freezeStatus: CheckResult["status"] = "unknown";
  let freezePlain = "We could not tell whether tokens can be frozen.";
  if (freeze === "no" || freeze === "") {
    freezePts = 0;
    freezeStatus = "good";
    freezePlain =
      "No one can freeze your tokens — they are truly yours once you hold them.";
  } else if (freeze !== null) {
    freezePts = 10;
    freezeStatus = "bad";
    freezePlain =
      "Someone can freeze tokens in any wallet — including yours — so you could be blocked from selling.";
  }
  checks.push({
    id: "freeze",
    title: "Freeze authority — can your tokens be frozen?",
    status: freezeStatus,
    plain: freezePlain,
    detail:
      freeze === null
        ? "Freeze authority unknown"
        : freeze === "no"
          ? "Freeze authority revoked"
          : `Freeze authority still active (${freeze.slice(0, 8)}…)`,
    points: freezePts,
  });

  // 5. Top-10 holder concentration
  const top10 = info?.top10Pct ?? null;
  let topPts = 10;
  let topStatus: CheckResult["status"] = "unknown";
  let topPlain = "We could not see how the tokens are spread across holders.";
  if (top10 !== null) {
    if (top10 < 20) {
      topPts = 0;
      topStatus = "good";
      topPlain =
        "Tokens are spread out — no small group can crash the price by selling all at once.";
    } else if (top10 < 40) {
      topPts = 10;
      topStatus = "warn";
      topPlain =
        "The 10 biggest wallets hold a noticeable share — if a few of them sell together, the price can drop fast.";
    } else if (top10 < 60) {
      topPts = 18;
      topStatus = "bad";
      topPlain =
        "The 10 biggest wallets hold most of the supply — a handful of sellers can crash this token.";
    } else {
      topPts = 25;
      topStatus = "bad";
      topPlain =
        "A tiny group of wallets controls almost everything — they can dump on everyone else at any moment.";
    }
  }
  checks.push({
    id: "holders",
    title: "Top holders — who controls the supply?",
    status: topStatus,
    plain: topPlain,
    detail:
      top10 === null
        ? "Top-10 holder share unknown"
        : `Top 10 wallets hold ${top10.toFixed(1)}% of supply${info?.holdersCount ? ` · ${info.holdersCount.toLocaleString()} holders total` : ""}`,
    points: topPts,
  });

  // 6. Sell pressure (last-hour trades on the top pool)
  const buys = pool?.buysH1 ?? null;
  const sells = pool?.sellsH1 ?? null;
  let sellPts = 0;
  let sellStatus: CheckResult["status"] = "unknown";
  let sellPlain =
    "Not enough recent trades to tell whether people are mostly buying or selling.";
  if (buys !== null && sells !== null && buys + sells > 0) {
    const share = sells / (buys + sells);
    if (share > 0.65) {
      sellPts = 15;
      sellStatus = "bad";
      sellPlain =
        "In the last hour, most traders were selling — people are rushing for the exit.";
    } else if (share > 0.55) {
      sellPts = 8;
      sellStatus = "warn";
      sellPlain =
        "In the last hour, sellers slightly outnumbered buyers — momentum is leaning down.";
    } else {
      sellPts = 0;
      sellStatus = "good";
      sellPlain =
        "In the last hour, buyers kept up with sellers — no panic selling right now.";
    }
    sellPlain += ` (${sells} sells vs ${buys} buys in the last hour)`;
  }
  const detailSell =
    buys === null || sells === null
      ? "Last-hour trade counts unavailable"
      : `${sells} sells / ${buys} buys in the last hour (${(((sells ?? 0) / Math.max(1, (buys ?? 0) + (sells ?? 0))) * 100).toFixed(0)}% sells)`;
  checks.push({
    id: "sellpressure",
    title: "Sell pressure — are people rushing out?",
    status: sellStatus,
    plain: sellPlain,
    detail: detailSell,
    points: sellPts,
  });

  // 7. 24h price move
  const chg = pool?.priceChangeH24 ?? null;
  let chgPts = 0;
  let chgStatus: CheckResult["status"] = "unknown";
  let chgPlain = "We could not see the price change over the last 24 hours.";
  if (chg !== null) {
    const a = Math.abs(chg);
    if (chg <= -50 || a >= 100) {
      chgPts = 10;
      chgStatus = "bad";
      chgPlain =
        chg > 0
          ? "The price exploded in the last 24 hours — tokens that pump this fast often crash just as fast."
          : "The price has already crashed hard in the last 24 hours — something is wrong.";
    } else if (a >= 50) {
      chgPts = 5;
      chgStatus = "warn";
      chgPlain =
        "The price moved a lot in the last 24 hours — expect wild swings.";
    } else {
      chgPts = 0;
      chgStatus = "good";
      chgPlain =
        "The price moved normally in the last 24 hours — no extreme pump or crash.";
    }
  }
  checks.push({
    id: "price24h",
    title: "24h price move — pump or crash?",
    status: chgStatus,
    plain: chgPlain,
    detail:
      chg === null
        ? "24h change unknown"
        : `Price ${chg >= 0 ? "+" : ""}${chg.toFixed(1)}% in the last 24h`,
    points: chgPts,
  });

  // 8. CoinGecko GT Score
  const gt = info?.gtScore ?? null;
  let gtPts = 0;
  let gtStatus: CheckResult["status"] = "unknown";
  let gtPlain = "CoinGecko has not scored this token yet.";
  if (gt !== null) {
    if (gt >= 70) {
      gtPts = 0;
      gtStatus = "good";
      gtPlain =
        "CoinGecko's own trust score is high — this token passes many of their checks.";
    } else if (gt >= 50) {
      gtPts = 5;
      gtStatus = "warn";
      gtPlain =
        "CoinGecko's own trust score is middling — the token passes some checks but not all.";
    } else {
      gtPts = 10;
      gtStatus = "bad";
      gtPlain =
        "CoinGecko's own trust score is low — their system flags problems with this token.";
    }
  }
  checks.push({
    id: "gtscore",
    title: "CoinGecko trust score (GT Score)",
    status: gtStatus,
    plain: gtPlain,
    detail:
      gt === null
        ? "GT Score unavailable"
        : `GT Score ${gt.toFixed(1)} / 100${info?.gtVerified ? " · verified by CoinGecko" : ""}`,
    points: gtPts,
  });

  const score = Math.min(
    100,
    checks.reduce((s, c) => s + c.points, 0),
  );
  const verdict: Verdict =
    score <= 29 ? "SAFE" : score <= 59 ? "CAUTION" : "DANGEROUS";
  return { score, verdict, checks };
}

export const VERDICT_COPY: Record<
  Verdict,
  { label: string; emoji: string; headline: string; advice: string }
> = {
  SAFE: {
    label: "SAFE",
    emoji: "✅",
    headline: "Looks OK — no major red flags found",
    advice:
      "This token passed our basic checks. That does not mean it is a good investment — prices can still fall. Never put in money you cannot afford to lose.",
  },
  CAUTION: {
    label: "BE CAREFUL",
    emoji: "⚠️",
    headline: "Some warning signs — think twice before buying",
    advice:
      "There are real risks here. If you still want in, use a small amount, and check the red flags below first.",
  },
  DANGEROUS: {
    label: "DANGEROUS",
    emoji: "🛑",
    headline: "Major red flags — buying this is very risky",
    advice:
      "Several checks failed at once. Most tokens like this lose most of their value. The safest move is to walk away.",
  },
};
