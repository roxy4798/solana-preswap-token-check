// Data layer — CoinGecko API (official TypeScript SDK) with a keyless fallback.
//
// How it works (see README "How CoinGecko API is used"):
//  1. The official SDK `@coingecko/coingecko-typescript` is the primary client.
//     - With VITE_COINGECKO_PRO_API_KEY set: Pro environment
//       (https://pro-api.coingecko.com, header x-cg-pro-api-key).
//     - With VITE_COINGECKO_API_KEY set: Demo environment
//       (https://api.coingecko.com, header x-cg-demo-api-key).
//     - Keyless: the SDK still serves the keyless endpoints (e.g. /simple/price).
//  2. CoinGecko's onchain endpoints return 401 without a key (verified live
//     2026-12-10, and documented in the official CoinGecko Agent Skill:
//     "Keyless can't call /onchain (it returns 401), so use
//     https://api.geckoterminal.com/api/v2 with the same path minus /onchain
//     instead"). So when the SDK call is unauthenticated, we fall back to the
//     public GeckoTerminal API — CoinGecko's own onchain data service, the
//     same dataset, no key required. The UI always shows which source served
//     the data ("Data by CoinGecko" attribution is shown either way).
//  3. Runtime validation: every API response is validated with Zod before
//     anything is displayed. A response that fails validation is treated as
//     an error, never rendered as numbers.
//  4. Rate limiting: all fetches go through a serialized queue with a
//     minimum gap plus bounded 429/5xx backoff (see rateLimit.ts); TanStack Query caches each token for
//     60s. No mock or fake data anywhere: if both sources fail, the caller
//     gets a real error and the UI shows an honest error state.

import Coingecko from "@coingecko/coingecko-typescript";
import { z } from "zod";
import { rateLimitedFetch } from "./rateLimit";
import type {
  PoolData,
  RecentTrade,
  TokenInfoData,
  TokenReport,
} from "./types";

const GT_BASE = import.meta.env.DEV
  ? "/_gt/api/v2" // dev-server proxy (see vite.config.ts) — the VM browser cannot reach the internet directly
  : "https://api.geckoterminal.com/api/v2";
const NETWORK = "solana";

const demoKey = import.meta.env.VITE_COINGECKO_API_KEY as string | undefined;
const proKey = import.meta.env.VITE_COINGECKO_PRO_API_KEY as string | undefined;

export const hasApiKey = Boolean(demoKey || proKey);

const cg = new Coingecko(
  proKey
    ? { proAPIKey: proKey, environment: "pro", maxRetries: 1 }
    : demoKey
      ? { demoAPIKey: demoKey, environment: "demo", maxRetries: 1 }
      : { environment: "demo", maxRetries: 1 },
);

// --- Zod schemas: runtime validation of every API response ---------------

const NumString = z.union([z.number(), z.string()]).transform((v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
});

const TokenAttributesSchema = z
  .object({
    address: z.string().optional(),
    name: z.string().optional(),
    symbol: z.string().optional(),
    decimals: z.number().optional(),
    image_url: z.string().optional(),
    price_usd: NumString.nullable().optional(),
    market_cap_usd: NumString.nullable().optional(),
    fdv_usd: NumString.nullable().optional(),
    total_supply: z.union([z.number(), z.string()]).optional(),
    coingecko_coin_id: z.string().nullable().optional(),
    volume_usd: z
      .object({ h24: NumString.nullable().optional() })
      .passthrough()
      .optional(),
  })
  .passthrough();

const PoolAttributesSchema = z
  .object({
    address: z.string().optional(),
    name: z.string().optional(),
    pool_created_at: z.string().nullable().optional(),
    reserve_in_usd: NumString.nullable().optional(),
    fdv_usd: NumString.nullable().optional(),
    price_change_percentage: z
      .object({
        h24: NumString.nullable().optional(),
        h1: NumString.nullable().optional(),
      })
      .passthrough()
      .optional(),
    volume_usd: z
      .object({ h24: NumString.nullable().optional() })
      .passthrough()
      .optional(),
    transactions: z
      .object({
        h1: z
          .object({
            buys: NumString.nullable().optional(),
            sells: NumString.nullable().optional(),
          })
          .passthrough()
          .optional(),
        h24: z
          .object({
            buys: NumString.nullable().optional(),
            sells: NumString.nullable().optional(),
          })
          .passthrough()
          .optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

const TokenResponseSchema = z
  .object({
    data: z.object({
      attributes: TokenAttributesSchema,
      relationships: z
        .object({
          top_pools: z
            .object({ data: z.array(z.object({ id: z.string() })).optional() })
            .optional(),
        })
        .optional(),
    }),
    included: z
      .array(
        z.object({
          id: z.string(),
          type: z.string(),
          attributes: PoolAttributesSchema,
        }),
      )
      .optional(),
  })
  .passthrough();

const TokenInfoResponseSchema = z
  .object({
    data: z.object({
      attributes: z
        .object({
          gt_score: NumString.nullable().optional(),
          gt_verified: z.boolean().nullable().optional(),
          mint_authority: z.union([z.string(), z.null()]).optional(),
          freeze_authority: z.union([z.string(), z.null()]).optional(),
          holders: z
            .object({
              count: NumString.nullable().optional(),
              distribution_percentage: z
                .object({
                  top_10: NumString.nullable().optional(),
                })
                .passthrough()
                .optional(),
            })
            .passthrough()
            .optional(),
          websites: z.array(z.string()).optional(),
          twitter_handle: z.string().nullable().optional(),
          description: z.string().nullable().optional(),
        })
        .passthrough(),
    }),
  })
  .passthrough();

const TradesResponseSchema = z
  .object({
    data: z
      .array(
        z.object({
          attributes: z
            .object({
              kind: z.string(),
              volume_in_usd: NumString.nullable().optional(),
              block_timestamp: z.string().optional(),
              tx_hash: z.string().optional(),
            })
            .passthrough(),
        }),
      )
      .optional(),
  })
  .passthrough();

const OhlcvResponseSchema = z
  .object({
    data: z.object({
      attributes: z
        .object({
          ohlcv_list: z.array(
            z.tuple([
              z.number(),
              z.number(),
              z.number(),
              z.number(),
              z.number(),
              z.number(),
            ]),
          ),
        })
        .passthrough(),
    }),
  })
  .passthrough();

// --- Parsing (only ever called with Zod-validated data) -------------------

function parsePool(raw: z.infer<typeof PoolAttributesSchema>): PoolData {
  return {
    address: raw.address ?? "",
    name: raw.name ?? "",
    dex: null,
    createdAt: raw.pool_created_at ?? null,
    reserveUsd: raw.reserve_in_usd ?? null,
    volumeH24Usd: raw.volume_usd?.h24 ?? null,
    priceChangeH24: raw.price_change_percentage?.h24 ?? null,
    priceChangeH1: raw.price_change_percentage?.h1 ?? null,
    buysH1: raw.transactions?.h1?.buys ?? null,
    sellsH1: raw.transactions?.h1?.sells ?? null,
    buysH24: raw.transactions?.h24?.buys ?? null,
    sellsH24: raw.transactions?.h24?.sells ?? null,
    fdvUsd: raw.fdv_usd ?? null,
  };
}

function parseReport(
  address: string,
  tokenJson: z.infer<typeof TokenResponseSchema>,
  infoJson: z.infer<typeof TokenInfoResponseSchema> | null,
  tradesJson: z.infer<typeof TradesResponseSchema> | null,
  source: "coingecko" | "geckoterminal",
  unavailable: string[],
): TokenReport {
  const a = tokenJson.data.attributes;
  const pools = (tokenJson.included ?? []).filter((i) => i.type === "pool");
  const topPool = pools.length > 0 ? parsePool(pools[0].attributes) : null;

  let info: TokenInfoData | null = null;
  if (infoJson) {
    const ia = infoJson.data.attributes;
    info = {
      gtScore: ia.gt_score ?? null,
      gtVerified: typeof ia.gt_verified === "boolean" ? ia.gt_verified : null,
      mintAuthority: ia.mint_authority === undefined ? null : ia.mint_authority,
      freezeAuthority:
        ia.freeze_authority === undefined ? null : ia.freeze_authority,
      holdersCount: ia.holders?.count ?? null,
      top10Pct: ia.holders?.distribution_percentage?.top_10 ?? null,
      websites: ia.websites ?? [],
      twitterHandle: ia.twitter_handle ?? null,
      description: ia.description ?? null,
    };
  }

  const recentTrades: RecentTrade[] = (tradesJson?.data ?? [])
    .slice(0, 10)
    .map((t) => ({
      kind: t.attributes.kind === "sell" ? "sell" : "buy",
      volumeUsd: t.attributes.volume_in_usd ?? 0,
      timestamp: t.attributes.block_timestamp ?? "",
      txHash: t.attributes.tx_hash ?? "",
    }));

  return {
    address,
    name: a.name ?? "Unknown token",
    symbol: a.symbol ?? "???",
    decimals: typeof a.decimals === "number" ? a.decimals : 9,
    imageUrl: a.image_url ?? null,
    priceUsd: a.price_usd ?? null,
    marketCapUsd: a.market_cap_usd ?? null,
    fdvUsd: a.fdv_usd ?? null,
    volumeH24Usd: a.volume_usd?.h24 ?? null,
    coingeckoCoinId: a.coingecko_coin_id ?? null,
    topPool,
    info,
    recentTrades,
    source,
    fetchedAt: new Date().toISOString(),
    unavailable,
  };
}

async function fetchJson(
  url: string,
  backoffMs?: readonly number[],
): Promise<unknown> {
  // Serialized queue + bounded 429/5xx backoff (see rateLimit.ts): the
  // keyless per-IP limit is ~10 calls/min, so a transient 429 should
  // delay the verdict, not fail it.
  const res = await rateLimitedFetch(
    url,
    { headers: { Accept: "application/json" } },
    backoffMs,
  );
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} from ${url}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return res.json() as Promise<unknown>;
}

/** CoinGecko's own health signal, fetched keyless through the SDK. */
export async function fetchSolPriceUsd(): Promise<number | null> {
  // In dev the browser cannot reach api.coingecko.com directly (VM egress
  // proxy), so route through the dev-server proxy instead (see vite.config.ts).
  if (import.meta.env.DEV) {
    try {
      const res = await fetch(
        "/_cg/api/v3/simple/price?ids=solana&vs_currencies=usd",
      );
      if (!res.ok) return null;
      const data = (await res.json()) as Record<string, { usd?: number }>;
      return typeof data.solana?.usd === "number" ? data.solana.usd : null;
    } catch {
      return null;
    }
  }
  try {
    const res = await cg.simple.price.get({
      ids: "solana",
      vs_currencies: "usd",
    });
    const v = (res as unknown as Record<string, { usd?: number }>).solana?.usd;
    return typeof v === "number" ? v : null;
  } catch {
    return null;
  }
}

export interface OhlcvCandle {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** Last 30 daily candles for a pool (GeckoTerminal OHLCV, keyless). */
export async function fetchPoolOhlcv(
  poolAddress: string,
): Promise<OhlcvCandle[] | null> {
  try {
    const raw = await fetchJson(
      `${GT_BASE}/networks/${NETWORK}/pools/${poolAddress}/ohlcv/day?aggregate=1&limit=30`,
    );
    const parsed = OhlcvResponseSchema.safeParse(raw);
    if (!parsed.success) return null;
    return parsed.data.data.attributes.ohlcv_list
      .map(([time, open, high, low, close, volume]) => ({
        time,
        open,
        high,
        low,
        close,
        volume,
      }))
      .sort((a, b) => a.time - b.time);
  } catch {
    return null;
  }
}

const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isValidSolanaAddress(addr: string): boolean {
  return SOLANA_ADDRESS_RE.test(addr.trim());
}

export class TokenCheckError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

/**
 * Fetch a full token report. Tries the CoinGecko API via the official SDK
 * first (works with a Demo/Pro key); without a key the onchain endpoints
 * answer 401, so we fall back to the public GeckoTerminal API (same
 * CoinGecko onchain dataset). Throws TokenCheckError on failure — the UI
 * shows the honest error, never invented numbers.
 */
export async function fetchTokenReport(
  addressRaw: string,
): Promise<TokenReport> {
  const address = addressRaw.trim();
  if (!isValidSolanaAddress(address)) {
    throw new TokenCheckError(
      "That does not look like a Solana token address. A token address is a long mix of letters and numbers, usually 32–44 characters.",
    );
  }

  // --- Path A: CoinGecko API via the official SDK (needs a key for /onchain) ---
  if (hasApiKey) {
    try {
      const [tokenRaw, infoRaw, tradesRaw] = await Promise.all([
        cg.get(`/onchain/networks/${NETWORK}/tokens/${address}`, {
          query: { include: "top_pools" },
        }),
        cg.get(`/onchain/networks/${NETWORK}/tokens/${address}/info`),
        // Recent trades are a paid endpoint; they 403 on Demo — tolerated.
        cg
          .get(`/onchain/networks/${NETWORK}/tokens/${address}/trades`)
          .catch(() => null),
      ]);
      const tokenJson = TokenResponseSchema.safeParse(tokenRaw);
      if (!tokenJson.success)
        throw new Error("CoinGecko token response failed validation");
      const infoJson = TokenInfoResponseSchema.safeParse(infoRaw);
      const tradesJson = tradesRaw
        ? TradesResponseSchema.safeParse(tradesRaw)
        : null;
      const unavailable: string[] = [];
      if (!tradesJson?.success)
        unavailable.push(
          "Recent trades need a paid CoinGecko plan, so the trade list is empty.",
        );
      return parseReport(
        address,
        tokenJson.data,
        infoJson.success ? infoJson.data : null,
        tradesJson?.success ? tradesJson.data : null,
        "coingecko",
        unavailable,
      );
    } catch (e) {
      // Fall through to the keyless path instead of failing the user.
      console.warn(
        "CoinGecko SDK onchain call failed, falling back to GeckoTerminal:",
        e,
      );
    }
  }

  // --- Path B: public GeckoTerminal API (CoinGecko onchain data, no key) ---
  const unavailable: string[] = [];
  try {
    const [tokenRaw, infoRaw] = await Promise.all([
      fetchJson(
        `${GT_BASE}/networks/${NETWORK}/tokens/${address}?include=top_pools`,
      ),
      fetchJson(`${GT_BASE}/networks/${NETWORK}/tokens/${address}/info`).catch(
        () => null,
      ),
    ]);
    const tokenJson = TokenResponseSchema.safeParse(tokenRaw);
    if (!tokenJson.success) {
      throw new TokenCheckError(
        "The data service returned a response we could not understand. Please try again in a moment.",
      );
    }
    const infoJson = infoRaw
      ? TokenInfoResponseSchema.safeParse(infoRaw)
      : null;
    if (!infoJson?.success)
      unavailable.push(
        "Token safety details (mint/freeze authority) were unavailable for this token.",
      );
    let tradesJson: z.infer<typeof TradesResponseSchema> | null = null;
    const topPoolId =
      tokenJson.data.data.relationships?.top_pools?.data?.[0]?.id;
    if (topPoolId) {
      const poolAddress = topPoolId.replace("solana_", "");
      // Trades are optional context: one short retry only, so a
      // rate-limited trades call never holds the verdict hostage.
      const tradesRaw = await fetchJson(
        `${GT_BASE}/networks/${NETWORK}/pools/${poolAddress}/trades?trade_volume_in_usd_greater_than=10`,
        [5_000],
      ).catch(() => null);
      const parsed = tradesRaw
        ? TradesResponseSchema.safeParse(tradesRaw)
        : null;
      tradesJson = parsed?.success ? parsed.data : null;
      if (!tradesJson)
        unavailable.push("Recent trades were unavailable for the top pool.");
    }
    return parseReport(
      address,
      tokenJson.data,
      infoJson?.success ? infoJson.data : null,
      tradesJson,
      "geckoterminal",
      unavailable,
    );
  } catch (e) {
    if (e instanceof TokenCheckError) throw e;
    const status = (e as { status?: number }).status;
    if (status === 404) {
      throw new TokenCheckError(
        "We could not find this token on Solana. Double-check the address — it may be mistyped, or the token may have no trading pool yet.",
        404,
      );
    }
    if (status === 429) {
      throw new TokenCheckError(
        "CoinGecko is rate-limiting us right now (free tier). Please wait a minute and try again.",
        429,
      );
    }
    throw new TokenCheckError(
      "We could not reach the CoinGecko data service right now. Check your connection and try again — we will not guess the numbers.",
      status,
    );
  }
}
