// Shared types for the Pre-Swap Token Check.
// All market figures come from live CoinGecko / GeckoTerminal data — never mocked.

export interface PoolData {
  address: string;
  name: string;
  dex: string | null;
  createdAt: string | null;
  reserveUsd: number | null;
  volumeH24Usd: number | null;
  priceChangeH24: number | null;
  priceChangeH1: number | null;
  buysH1: number | null;
  sellsH1: number | null;
  buysH24: number | null;
  sellsH24: number | null;
  fdvUsd: number | null;
}

export interface TokenInfoData {
  gtScore: number | null;
  gtVerified: boolean | null;
  mintAuthority: string | null; // "no" = revoked, an address = still active, null = unknown
  freezeAuthority: string | null;
  holdersCount: number | null;
  top10Pct: number | null;
  websites: string[];
  twitterHandle: string | null;
  description: string | null;
}

export interface RecentTrade {
  kind: "buy" | "sell";
  volumeUsd: number;
  timestamp: string;
  txHash: string;
}

export interface TokenReport {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  imageUrl: string | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  volumeH24Usd: number | null;
  coingeckoCoinId: string | null;
  topPool: PoolData | null;
  info: TokenInfoData | null;
  recentTrades: RecentTrade[];
  /** Which live source served this report. */
  source: "coingecko" | "geckoterminal";
  fetchedAt: string;
  /** True when a check could not be evaluated because the plan/API did not return it. */
  unavailable: string[];
}

export type Verdict = "SAFE" | "CAUTION" | "DANGEROUS";

export interface CheckResult {
  id: string;
  title: string;
  /** Short plain-language status line, e.g. "Good — deep liquidity". */
  status: "good" | "warn" | "bad" | "unknown";
  /** One plain-language sentence a crypto newcomer can understand. */
  plain: string;
  /** The raw value behind the verdict, for transparency. */
  detail: string;
  points: number;
}

export interface ScoreResult {
  score: number; // 0–100, higher = riskier
  verdict: Verdict;
  checks: CheckResult[];
}
