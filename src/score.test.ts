// Unit tests for the risk score — the heart of the verdict.
// Run: npm test (Vitest). No network calls here: scores are computed from
// fixed, hand-built reports so the verdict math is reproducible.
import { describe, expect, it } from "vitest";
import { isValidSolanaAddress } from "./lib/coingecko";
import { jupiterPremiumPct } from "./lib/jupiter";
import { scoreToken } from "./lib/score";
import type { TokenReport } from "./lib/types";

function report(over: Partial<TokenReport>): TokenReport {
  return {
    address: "So11111111111111111111111111111111111111112",
    name: "Test Token",
    symbol: "TEST",
    decimals: 9,
    imageUrl: null,
    priceUsd: 1,
    marketCapUsd: 1_000_000,
    fdvUsd: 1_000_000,
    volumeH24Usd: 100_000,
    coingeckoCoinId: null,
    topPool: null,
    info: null,
    recentTrades: [],
    source: "geckoterminal",
    fetchedAt: new Date().toISOString(),
    unavailable: [],
    ...over,
  };
}

describe("scoreToken", () => {
  it("scores a healthy token SAFE", () => {
    const r = scoreToken(
      report({
        topPool: {
          address: "pool1",
          name: "TEST / SOL",
          dex: null,
          createdAt: new Date(Date.now() - 400 * 86400_000).toISOString(),
          reserveUsd: 2_000_000,
          volumeH24Usd: 500_000,
          priceChangeH24: 2,
          priceChangeH1: 0,
          buysH1: 100,
          sellsH1: 90,
          buysH24: 1000,
          sellsH24: 900,
          fdvUsd: 1_000_000,
        },
        info: {
          gtScore: 85,
          gtVerified: true,
          mintAuthority: "no",
          freezeAuthority: "no",
          holdersCount: 50_000,
          top10Pct: 12,
          websites: [],
          twitterHandle: null,
          description: null,
        },
      }),
    );
    expect(r.verdict).toBe("SAFE");
    expect(r.score).toBeLessThanOrEqual(29);
    expect(r.checks).toHaveLength(8);
  });

  it("scores a brand-new, low-liquidity token with live mint authority DANGEROUS", () => {
    const r = scoreToken(
      report({
        topPool: {
          address: "pool2",
          name: "SCAM / SOL",
          dex: null,
          createdAt: new Date(Date.now() - 5 * 3600_000).toISOString(),
          reserveUsd: 3_000,
          volumeH24Usd: 50_000,
          priceChangeH24: 1200,
          priceChangeH1: 50,
          buysH1: 10,
          sellsH1: 90,
          buysH24: 100,
          sellsH24: 900,
          fdvUsd: 1_000_000,
        },
        info: {
          gtScore: 20,
          gtVerified: false,
          mintAuthority: "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin",
          freezeAuthority: "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin",
          holdersCount: 42,
          top10Pct: 78,
          websites: [],
          twitterHandle: null,
          description: null,
        },
      }),
    );
    expect(r.verdict).toBe("DANGEROUS");
    expect(r.score).toBeGreaterThanOrEqual(60);
  });

  it("never exceeds 100 and never goes below 0", () => {
    const r = scoreToken(report({}));
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });
});

describe("isValidSolanaAddress", () => {
  it("accepts real mint addresses", () => {
    expect(
      isValidSolanaAddress("So11111111111111111111111111111111111111112"),
    ).toBe(true);
    expect(
      isValidSolanaAddress("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"),
    ).toBe(true);
  });
  it("rejects junk", () => {
    expect(isValidSolanaAddress("")).toBe(false);
    expect(isValidSolanaAddress("hello")).toBe(false);
    expect(isValidSolanaAddress("0x1234")).toBe(false);
  });
});

describe("jupiterPremiumPct", () => {
  it("computes the swap premium", () => {
    expect(jupiterPremiumPct(1.1, 1)).toBeCloseTo(10);
    expect(jupiterPremiumPct(0.9, 1)).toBeCloseTo(-10);
    expect(jupiterPremiumPct(1, 0)).toBeNull();
  });
});
