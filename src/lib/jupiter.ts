// Jupiter swap-price comparison (public Quote API, no key).
//
// Asks Jupiter what 1 SOL actually buys of the token right now, converts
// that to an implied USD price using the live SOL price from CoinGecko, and
// compares it with the CoinGecko market price. A big gap means the swap
// route is thin or the market price is stale — either way, a newcomer
// should know before swapping.
//
// Uses the current Jupiter endpoint (verified live 2026-12-10):
//   GET https://lite-api.jup.ag/swap/v1/quote
// The old quote-api.jup.ag host no longer answers. All responses are
// validated with Zod; on any failure the caller gets `null` (unavailable)
// or a `noRoute` result — never an invented price.

import { z } from "zod";
import { rateLimited } from "./rateLimit";

const JUPITER_QUOTE_URL = import.meta.env.DEV
  ? "/_jup/swap/v1/quote" // dev-server proxy (see vite.config.ts)
  : "https://lite-api.jup.ag/swap/v1/quote";
export const SOL_MINT = "So11111111111111111111111111111111111111112";
/** 1 SOL, in lamports — the fixed quote size, so results are comparable. */
export const QUOTE_SOL_LAMPORTS = 1_000_000_000;

const RoutePlanItemSchema = z
  .object({
    swapInfo: z.object({ label: z.string().optional() }).passthrough(),
  })
  .passthrough();

const QuoteResponseSchema = z
  .object({
    inAmount: z.string(),
    outAmount: z.string(),
    priceImpactPct: z.string().optional(),
    routePlan: z.array(RoutePlanItemSchema).optional(),
  })
  .passthrough();

export interface JupiterQuote {
  /** How many whole tokens 1 SOL buys on Jupiter right now. */
  tokensPerSol: number;
  /** Implied USD price per token, using the live SOL price. */
  impliedPriceUsd: number;
  priceImpactPct: number | null;
  routeLabels: string[];
  fetchedAt: string;
}

export interface JupiterResult {
  quote: JupiterQuote | null;
  /** True when Jupiter answered but has no swap route for this token. */
  noRoute: boolean;
  fetchedAt: string;
}

export async function fetchJupiterQuote(
  tokenMint: string,
  tokenDecimals: number,
  solPriceUsd: number,
): Promise<JupiterResult> {
  const fetchedAt = new Date().toISOString();
  if (tokenMint === SOL_MINT) {
    // Swapping SOL for SOL is meaningless; the market price IS the swap price.
    return {
      quote: {
        tokensPerSol: 1,
        impliedPriceUsd: solPriceUsd,
        priceImpactPct: 0,
        routeLabels: ["SOL"],
        fetchedAt,
      },
      noRoute: false,
      fetchedAt,
    };
  }
  try {
    const url =
      `${JUPITER_QUOTE_URL}?inputMint=${SOL_MINT}` +
      `&outputMint=${encodeURIComponent(tokenMint)}` +
      `&amount=${QUOTE_SOL_LAMPORTS}&slippageBps=50`;
    const res = await rateLimited(() =>
      fetch(url, { headers: { Accept: "application/json" } }),
    );
    if (!res.ok) {
      // Jupiter returns 400 with "No routes found" for unswappable tokens.
      if (res.status === 400) return { quote: null, noRoute: true, fetchedAt };
      return { quote: null, noRoute: false, fetchedAt };
    }
    const parsed = QuoteResponseSchema.safeParse(await res.json());
    if (!parsed.success) return { quote: null, noRoute: false, fetchedAt };
    const outBase = Number(parsed.data.outAmount);
    if (!Number.isFinite(outBase) || outBase <= 0)
      return { quote: null, noRoute: true, fetchedAt };
    const tokensPerSol = outBase / 10 ** tokenDecimals;
    if (!Number.isFinite(tokensPerSol) || tokensPerSol <= 0)
      return { quote: null, noRoute: false, fetchedAt };
    return {
      quote: {
        tokensPerSol,
        impliedPriceUsd: solPriceUsd / tokensPerSol,
        priceImpactPct: parsed.data.priceImpactPct
          ? Number(parsed.data.priceImpactPct)
          : null,
        routeLabels: (parsed.data.routePlan ?? [])
          .map((r) => r.swapInfo.label)
          .filter((l): l is string => typeof l === "string" && l.length > 0)
          .filter((l, i, a) => a.indexOf(l) === i),
        fetchedAt,
      },
      noRoute: false,
      fetchedAt,
    };
  } catch {
    return { quote: null, noRoute: false, fetchedAt };
  }
}

/** Swap price vs market price, in percent. Positive = swap costs MORE than market. */
export function jupiterPremiumPct(
  jupiterPriceUsd: number,
  marketPriceUsd: number,
): number | null {
  if (!marketPriceUsd || marketPriceUsd <= 0) return null;
  return ((jupiterPriceUsd - marketPriceUsd) / marketPriceUsd) * 100;
}
