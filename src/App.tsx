import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  fetchPoolOhlcv,
  fetchSolPriceUsd,
  fetchTokenReport,
  isValidSolanaAddress,
} from "./lib/coingecko";
import { fetchHolding, type Holding } from "./lib/solana";

// Helius is loaded lazily (dynamic import) so its large SDK stays out of the
// main bundle — it only loads when a Helius key is configured.
const heliusEnabled = Boolean(
  import.meta.env.VITE_HELIUS_API_KEY as string | undefined,
);

import PriceChart from "./components/PriceChart";
import { fetchJupiterQuote, jupiterPremiumPct } from "./lib/jupiter";
import { scoreToken, VERDICT_COPY } from "./lib/score";
import type { CheckResult, TokenReport } from "./lib/types";
import { fetchVybeTopHolders, vybeEnabled } from "./lib/vybe";
import "./App.css";

const EXAMPLES = [
  {
    label: "Wrapped SOL — usually safe",
    address: "So11111111111111111111111111111111111111112",
  },
  {
    label: "USDC — stablecoin, usually safe",
    address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  },
  {
    label: "BONK — popular memecoin",
    address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  },
  {
    label: "TWO — brand-new, very risky",
    address: "7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump",
  },
];

function fmtUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  if (n === 0) return "$0";
  if (n < 0.000001) return `$${n.toExponential(1)}`;
  if (n < 1) return `$${n.toFixed(4)}`;
  if (n < 1_000) return `$${n.toFixed(2)}`;
  if (n < 1_000_000) return `$${(n / 1_000).toFixed(1)}k`;
  if (n < 1_000_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  return `$${(n / 1_000_000_000).toFixed(2)}B`;
}

function fmtPct(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
}

function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${Math.round(s)}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${(s / 3600).toFixed(1)}h ago`;
}

function SourceLine({
  source,
  fetchedAt,
}: {
  source: string;
  fetchedAt: string;
}) {
  return (
    <p className="muted small source-line">
      Source: {source} · Updated {timeAgo(fetchedAt)} (
      {new Date(fetchedAt).toLocaleTimeString()})
    </p>
  );
}

const STATUS_STYLE: Record<
  string,
  { border: string; badge: string; icon: string }
> = {
  good: { border: "#15803d", badge: "#dcfce7", icon: "✓" },
  warn: { border: "#b45309", badge: "#fef3c7", icon: "!" },
  bad: { border: "#b91c1c", badge: "#fee2e2", icon: "✕" },
  unknown: { border: "#6b7280", badge: "#f3f4f6", icon: "?" },
};

function CheckCard({ check }: { check: CheckResult }) {
  const s = STATUS_STYLE[check.status];
  return (
    <div className="check-card" style={{ borderLeftColor: s.border }}>
      <div className="check-head">
        <span
          className="check-badge"
          style={{ background: s.badge, color: s.border }}
        >
          {s.icon}
        </span>
        <strong>{check.title}</strong>
        <span className="check-points">+{check.points} risk pts</span>
      </div>
      <p className="check-plain">{check.plain}</p>
      <p className="check-detail">{check.detail}</p>
    </div>
  );
}

function HoldingBox({ report }: { report: TokenReport }) {
  const { publicKey, connected } = useWallet();
  const [holding, setHolding] = useState<Holding | "loading" | "error" | null>(
    null,
  );

  if (!connected || !publicKey) {
    return (
      <div className="holding-box">
        <p>
          <strong>Do you already own this token?</strong>
        </p>
        <p className="muted">
          Optional — connect your Solana wallet to check. We only read your
          balance; we never ask you to sign anything.
        </p>
        <WalletMultiButton />
      </div>
    );
  }
  return (
    <div className="holding-box">
      <p>
        <strong>Your wallet:</strong> {publicKey.toBase58().slice(0, 6)}…
        {publicKey.toBase58().slice(-4)}
      </p>
      {holding === null && (
        <button
          type="button"
          className="btn secondary"
          onClick={async () => {
            setHolding("loading");
            const h = await fetchHolding(publicKey.toBase58(), report.address);
            setHolding(h ?? "error");
          }}
        >
          Check if I hold {report.symbol}
        </button>
      )}
      {holding === "loading" && <p>Checking your wallet on Solana…</p>}
      {holding === "error" && (
        <p>
          Could not read your wallet right now — the public Solana RPC may be
          busy. Try again in a moment.
        </p>
      )}
      {holding !== null && holding !== "loading" && holding !== "error" && (
        <p className="holding-result">
          {holding.balance > 0 ? (
            <>
              You hold{" "}
              <strong>
                {holding.balance.toLocaleString()} {report.symbol}
              </strong>{" "}
              in this wallet. Remember: holding it does not make it safe — the
              checks above still apply.
            </>
          ) : (
            <>You do not hold any {report.symbol} in this wallet.</>
          )}
        </p>
      )}
      <WalletMultiButton />
      <SourceLine
        source="Solana mainnet RPC (read-only)"
        fetchedAt={new Date().toISOString()}
      />
    </div>
  );
}

function JupiterPanel({
  report,
  solPriceUsd,
}: {
  report: TokenReport;
  solPriceUsd: number | null;
}) {
  const q = useQuery({
    queryKey: ["jupiter-quote", report.address],
    queryFn: () =>
      fetchJupiterQuote(report.address, report.decimals, solPriceUsd ?? 0),
    enabled: solPriceUsd !== null,
    staleTime: 60_000,
    retry: 1,
  });
  return (
    <section className="panel">
      <h3>What would a swap actually cost you?</h3>
      {q.isPending && (
        <p className="muted">
          Asking Jupiter what 1 SOL buys of this token right now…
        </p>
      )}
      {q.isError && (
        <p className="muted">
          Jupiter did not answer — the swap comparison is unavailable right now.
          The verdict above does not depend on it.
        </p>
      )}
      {q.data?.noRoute && (
        <p className="warn-text">
          ⚠️ Jupiter has <strong>no swap route</strong> for this token — you may
          not be able to sell it at all, even if the price looks fine. That
          alone is a strong warning sign.
        </p>
      )}
      {q.data?.quote && report.priceUsd !== null && (
        <>
          <p>
            Right now, swapping <strong>1 SOL</strong> on Jupiter buys about{" "}
            <strong>
              {q.data.quote.tokensPerSol.toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })}{" "}
              {report.symbol}
            </strong>{" "}
            — an implied price of{" "}
            <strong>{fmtUsd(q.data.quote.impliedPriceUsd)}</strong> per token,
            vs the market price of <strong>{fmtUsd(report.priceUsd)}</strong>{" "}
            from CoinGecko.
          </p>
          {(() => {
            const prem = jupiterPremiumPct(
              q.data.quote.impliedPriceUsd,
              report.priceUsd,
            );
            if (prem === null) return null;
            if (Math.abs(prem) < 2)
              return (
                <p className="good-text">
                  ✅ The swap price matches the market price (within{" "}
                  {Math.abs(prem).toFixed(1)}%) — you would get a fair deal.
                </p>
              );
            if (prem > 0)
              return (
                <p className="warn-text">
                  ⚠️ The swap price is <strong>{prem.toFixed(1)}% above</strong>{" "}
                  the market price — you would overpay. Thin trading routes do
                  this.
                </p>
              );
            return (
              <p className="warn-text">
                ⚠️ The swap price is{" "}
                <strong>{Math.abs(prem).toFixed(1)}% below</strong> the market
                price — the market price may be stale, or selling pressure is
                pushing the swap price down.
              </p>
            );
          })()}
          <p className="muted small">
            Price impact for 1 SOL:{" "}
            {q.data.quote.priceImpactPct === null
              ? "unknown"
              : `${q.data.quote.priceImpactPct.toFixed(2)}%`}
            {q.data.quote.routeLabels.length > 0
              ? ` · Route via ${q.data.quote.routeLabels.join(" → ")}`
              : ""}
          </p>
          <SourceLine
            source="Jupiter Quote API (lite-api.jup.ag, public, no key)"
            fetchedAt={q.data.fetchedAt}
          />
        </>
      )}
      {q.data?.quote && report.priceUsd === null && (
        <p className="muted">
          Jupiter quoted a swap price, but CoinGecko has no market price to
          compare it with.
        </p>
      )}
    </section>
  );
}

function HeliusPanel({ report }: { report: TokenReport }) {
  const q = useQuery({
    queryKey: ["helius-asset", report.address],
    queryFn: async () => {
      const { fetchHeliusAsset } = await import("./lib/helius");
      return fetchHeliusAsset(report.address);
    },
    staleTime: 60_000,
    retry: 1,
  });
  if (!heliusEnabled) return null;
  return (
    <section className="panel">
      <h3>Onchain cross-check (Helius DAS)</h3>
      {q.isPending && (
        <p className="muted">Reading the token's onchain record via Helius…</p>
      )}
      {q.data === null && !q.isPending && (
        <p className="muted">
          Helius could not read this token's onchain record right now. The main
          verdict above is unaffected.
        </p>
      )}
      {q.data && (
        <>
          <p>
            Helius confirms this token as{" "}
            <strong>
              {q.data.name ?? report.name} ({q.data.symbol ?? report.symbol})
            </strong>
            {q.data.supply !== null
              ? `, total supply ${q.data.supply.toLocaleString()}`
              : ""}
            . Mint authority:{" "}
            <strong>
              {q.data.mintAuthority ? "still active" : "revoked / none"}
            </strong>
            ; freeze authority:{" "}
            <strong>
              {q.data.freezeAuthority ? "still active" : "revoked / none"}
            </strong>
            {q.data.mutable !== null
              ? `; metadata is ${q.data.mutable ? "still changeable" : "locked"}`
              : ""}
            .
          </p>
          <p className="muted small">
            This is an independent cross-check of the same facts CoinGecko
            reported above — if the two disagree, treat the token as riskier.
          </p>
          <SourceLine
            source="Helius DAS API (helius.dev)"
            fetchedAt={q.data.fetchedAt}
          />
        </>
      )}
    </section>
  );
}

function VybeLine({ report }: { report: TokenReport }) {
  const q = useQuery({
    queryKey: ["vybe-top-holders", report.address],
    queryFn: () => fetchVybeTopHolders(report.address),
    staleTime: 60_000,
    retry: 0,
  });
  if (!vybeEnabled) return null;
  if (q.isPending)
    return <p className="muted small">Cross-checking top holders with Vybe…</p>;
  if (!q.data) return null;
  return (
    <p className="muted small">
      Independent cross-check (Vybe): the top 10 wallets hold{" "}
      {q.data.top10Pct.toFixed(1)}% of supply
      {report.info?.top10Pct !== null && report.info?.top10Pct !== undefined
        ? `, vs ${report.info.top10Pct.toFixed(1)}% from CoinGecko`
        : ""}
      .
    </p>
  );
}

function ChartPanel({ report }: { report: TokenReport }) {
  const poolAddress = report.topPool?.address;
  const q = useQuery({
    queryKey: ["ohlcv", poolAddress],
    queryFn: () => fetchPoolOhlcv(poolAddress ?? ""),
    enabled: Boolean(poolAddress),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  return (
    <section className="panel">
      <h3>Price — last 30 days</h3>
      {q.isPending && <p className="muted">Loading the price chart…</p>}
      {q.data && q.data.length > 0 && (
        <>
          <PriceChart candles={q.data} symbol={report.symbol} />
          <SourceLine
            source="CoinGecko onchain OHLCV (GeckoTerminal), daily candles, USD"
            fetchedAt={new Date().toISOString()}
          />
        </>
      )}
      {q.data && q.data.length === 0 && (
        <p className="muted">
          No price history available for this token's biggest pool.
        </p>
      )}
      {q.isError && (
        <p className="muted">The price chart is unavailable right now.</p>
      )}
    </section>
  );
}

function Result({
  report,
  solPriceUsd,
}: {
  report: TokenReport;
  solPriceUsd: number | null;
}) {
  const score = useMemo(() => scoreToken(report), [report]);
  const copy = VERDICT_COPY[score.verdict];
  const verdictColor =
    score.verdict === "SAFE"
      ? "#15803d"
      : score.verdict === "CAUTION"
        ? "#b45309"
        : "#b91c1c";
  const verdictBg =
    score.verdict === "SAFE"
      ? "#dcfce7"
      : score.verdict === "CAUTION"
        ? "#fef3c7"
        : "#fee2e2";

  return (
    <section className="result">
      <div className="token-head">
        {report.imageUrl && (
          <img src={report.imageUrl} alt="" className="token-logo" />
        )}
        <div>
          <h2>
            {report.name} <span className="symbol">{report.symbol}</span>
          </h2>
          <p className="muted small">
            Price {fmtUsd(report.priceUsd)} · 24h{" "}
            {fmtPct(report.topPool?.priceChangeH24)} · 24h volume{" "}
            {fmtUsd(report.volumeH24Usd)}
          </p>
          <p className="muted small">
            Market cap {fmtUsd(report.marketCapUsd)} · Address{" "}
            <code>
              {report.address.slice(0, 8)}…{report.address.slice(-6)}
            </code>
          </p>
        </div>
      </div>

      <div
        className="verdict"
        style={{ background: verdictBg, borderColor: verdictColor }}
      >
        <div className="verdict-score">
          <span className="score-number" style={{ color: verdictColor }}>
            {score.score}
          </span>
          <span className="score-label">/ 100 risk</span>
        </div>
        <div>
          <div className="verdict-title" style={{ color: verdictColor }}>
            {copy.emoji} {copy.label}
          </div>
          <p className="verdict-headline">{copy.headline}</p>
          <p>{copy.advice}</p>
        </div>
      </div>

      <p className="muted small">
        This verdict is our own calculation from the live data below — it is not
        a CoinGecko rating, and it is not financial advice. Data by CoinGecko (
        {report.source === "coingecko"
          ? "CoinGecko API"
          : "GeckoTerminal, CoinGecko's onchain data"}
        ), fetched {timeAgo(report.fetchedAt)}.
      </p>

      <h3>The checks, in plain language</h3>
      <div className="checks">
        {score.checks.map((c) => (
          <CheckCard key={c.id} check={c} />
        ))}
      </div>
      <VybeLine report={report} />

      {report.unavailable.length > 0 && (
        <div className="notice">
          <strong>What we could not check:</strong>
          <ul>
            {report.unavailable.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
        </div>
      )}

      <ChartPanel report={report} />
      <JupiterPanel report={report} solPriceUsd={solPriceUsd} />
      <HeliusPanel report={report} />

      <h3>Recent trades on the biggest pool</h3>
      {report.recentTrades.length === 0 ? (
        <p className="muted">
          No recent trades available for this token right now.
        </p>
      ) : (
        <table className="trades">
          <thead>
            <tr>
              <th>Time</th>
              <th>Type</th>
              <th>Size (USD)</th>
            </tr>
          </thead>
          <tbody>
            {report.recentTrades.map((t) => (
              <tr key={t.txHash}>
                <td>{timeAgo(t.timestamp)}</td>
                <td
                  style={{
                    color: t.kind === "buy" ? "#15803d" : "#b91c1c",
                    fontWeight: 600,
                  }}
                >
                  {t.kind === "buy" ? "Buy ↑" : "Sell ↓"}
                </td>
                <td>{fmtUsd(t.volumeUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="muted small">
        Buys and sells are counted on the token&apos;s biggest trading pool,
        from live onchain trades.
      </p>
      <SourceLine
        source="CoinGecko onchain trades (GeckoTerminal)"
        fetchedAt={report.fetchedAt}
      />

      <HoldingBox report={report} />
    </section>
  );
}

export default function App() {
  const [input, setInput] = useState("");
  const [address, setAddress] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const solPrice = useQuery({
    queryKey: ["sol-price"],
    queryFn: fetchSolPriceUsd,
    staleTime: 60_000,
    retry: 1,
  });
  const reportQuery = useQuery({
    queryKey: ["token-report", address],
    queryFn: () => fetchTokenReport(address ?? ""),
    enabled: address !== null,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    // No query-level retry: the data layer already retries 429/5xx/network
    // failures with bounded backoff (rateLimit.ts). Retrying the whole
    // report on top of that would only double the calls against a
    // rate-limited free tier.
    retry: 0,
  });

  const inputError =
    touched && input.trim() !== "" && !isValidSolanaAddress(input)
      ? "That does not look like a Solana token address yet — keep typing, or tap an example below."
      : null;

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setTouched(true);
    const addr = input.trim();
    if (isValidSolanaAddress(addr)) setAddress(addr);
  }

  return (
    <div className="page">
      <header className="hero">
        <h1>🛡️ Pre-Swap Token Check</h1>
        <p className="tagline">
          Paste a Solana token address <strong>before you buy</strong> — get a
          plain-language verdict in seconds.
        </p>
        <p className="muted">
          No jargon. No swap, no transaction — this app only gives you
          information. SOL is {solPrice.data ? fmtUsd(solPrice.data) : "…"}{" "}
          right now (live, via CoinGecko).
        </p>
      </header>

      <main className="card">
        <form onSubmit={submit}>
          <label htmlFor="token-input">Solana token address</label>
          <div className="input-row">
            <input
              id="token-input"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setTouched(true);
              }}
              placeholder="Paste a token address, e.g. So11111111111111111111111111111111111111112"
              autoComplete="off"
              spellCheck={false}
            />
            <button
              className="btn primary"
              type="submit"
              disabled={reportQuery.isFetching || input.trim() === ""}
            >
              {reportQuery.isFetching ? "Checking…" : "Check this token"}
            </button>
          </div>
          {inputError && <p className="error">{inputError}</p>}
        </form>

        <div className="examples">
          <span className="muted">Try an example:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex.address}
              className="chip"
              type="button"
              onClick={() => {
                setInput(ex.address);
                setAddress(ex.address);
                setTouched(false);
              }}
            >
              {ex.label}
            </button>
          ))}
        </div>

        <p className="how">
          What we check: pool liquidity · pool age · mint &amp; freeze authority
          · top-holder concentration · sell pressure · 24h price move ·
          CoinGecko trust score — plus a live Jupiter swap-price comparison and
          a 30-day price chart.
        </p>

        {reportQuery.isPending && address !== null && (
          <div className="loading">Fetching live data from CoinGecko…</div>
        )}
        {reportQuery.isError && (
          <div className="error-box" role="alert">
            <strong>We could not check this token.</strong>
            <p>{(reportQuery.error as Error).message}</p>
            <button
              type="button"
              className="btn secondary"
              onClick={() => reportQuery.refetch()}
            >
              Try again
            </button>
          </div>
        )}
        {reportQuery.data && (
          <Result
            report={reportQuery.data}
            solPriceUsd={solPrice.data ?? null}
          />
        )}
      </main>

      <footer>
        <p>
          Data by{" "}
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
          >
            CoinGecko
          </a>{" "}
          — token, pool, trade and safety data come live from the CoinGecko API
          (GeckoTerminal onchain data when no API key is configured). The risk
          score and verdict are computed by this app, not by CoinGecko, and are
          not financial advice.
        </p>
        <p className="muted small">
          Built for the CoinGecko Long Tail hackathon (Consumer Apps track) ·
          Solana mainnet · Demo only — this app never moves funds or executes
          swaps.
        </p>
      </footer>
    </div>
  );
}
