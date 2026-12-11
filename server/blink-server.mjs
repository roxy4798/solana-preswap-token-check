// Solana Actions / Blink for the Pre-Swap Token Check.
//
// Run: `npm run actions`  (listens on http://localhost:8080)
//   GET  /api/actions/check  -> Action metadata (title, icon, input field)
//   POST /api/actions/check  -> runs the SAME live check as the web app and
//                              returns a "message" response (no transaction:
//                              this Action only reads data, it never moves funds).
//
// This mirrors src/lib/score.ts (same thresholds, same verdict bands) using
// live CoinGecko onchain data (GeckoTerminal public API, no key).
// To try it as a Blink, expose this server on a public URL (e.g. ngrok) and
// paste that URL into the Blinks Inspector at https://dial.to.
// Status 2026-12-10: implemented and tested locally with curl; NOT yet
// verified in the dial.to Inspector because no public URL exists yet.
// Do NOT claim inspector verification until a live URL is deployed.

import { createServer } from "node:http";

const PORT = Number(process.env.BLIP_PORT ?? process.env.PORT ?? 8080);
const GT = "https://api.geckoterminal.com/api/v2";
const ADDR_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const HEADERS = {
  "Content-Type": "application/json",
  "X-Action-Version": "2",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Action-Version, X-Blockchain-Ids",
};

function send(res, status, obj) {
  res.writeHead(status, HEADERS);
  res.end(JSON.stringify(obj));
}

function num(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function ageDays(iso) {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  return Number.isNaN(ms) || ms < 0 ? null : ms / 86_400_000;
}

// Compact mirror of src/lib/score.ts — same thresholds, same verdict bands.
function scoreReport({ liq, age, mint, freeze, top10, chg24, gt, sellShare }) {
  let score = 0;
  const flags = [];
  if (liq === null) {
    score += 20;
    flags.push("liquidity unknown");
  } else if (liq < 10_000) {
    score += 30;
    flags.push(`tiny liquidity ($${Math.round(liq)})`);
  } else if (liq < 100_000) {
    score += 20;
    flags.push("low liquidity");
  } else if (liq < 500_000) {
    score += 10;
  }
  if (age === null) score += 10;
  else if (age < 1) {
    score += 25;
    flags.push("pool created <1 day ago");
  } else if (age < 7) {
    score += 20;
    flags.push("pool only days old");
  } else if (age < 30) {
    score += 12;
  } else if (age < 180) score += 5;
  if (mint === null) score += 10;
  else if (mint !== "no") {
    score += 25;
    flags.push("mint authority still active");
  }
  if (freeze === null) score += 5;
  else if (freeze !== "no") {
    score += 10;
    flags.push("freeze authority still active");
  }
  if (top10 === null) score += 10;
  else if (top10 > 60) {
    score += 25;
    flags.push(`top 10 hold ${top10.toFixed(0)}%`);
  } else if (top10 > 40) {
    score += 18;
    flags.push(`top 10 hold ${top10.toFixed(0)}%`);
  } else if (top10 > 20) score += 10;
  if (sellShare !== null && sellShare > 0.65) {
    score += 15;
    flags.push("most traders selling in the last hour");
  } else if (sellShare !== null && sellShare > 0.55) score += 8;
  if (chg24 !== null && (Math.abs(chg24) >= 100 || chg24 <= -50)) {
    score += 10;
    flags.push(`extreme 24h move (${chg24.toFixed(0)}%)`);
  } else if (chg24 !== null && Math.abs(chg24) >= 50) score += 5;
  if (gt !== null && gt < 50) {
    score += 10;
    flags.push("low CoinGecko trust score");
  } else if (gt !== null && gt < 70) score += 5;
  score = Math.min(100, score);
  const verdict =
    score <= 29 ? "SAFE ✅" : score <= 59 ? "BE CAREFUL ⚠️" : "DANGEROUS 🛑";
  return { score, verdict, flags };
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.json();
}

async function checkToken(address) {
  const [token, info] = await Promise.all([
    fetchJson(`${GT}/networks/solana/tokens/${address}?include=top_pools`),
    fetchJson(`${GT}/networks/solana/tokens/${address}/info`).catch(() => null),
  ]);
  const a = token.data.attributes;
  const pool = (token.included ?? []).find((i) => i.type === "pool");
  const pa = pool?.attributes ?? {};
  const txH1 = pa.transactions?.h1 ?? {};
  const buys = num(txH1.buys);
  const sells = num(txH1.sells);
  const sellShare =
    buys !== null && sells !== null && buys + sells > 0
      ? sells / (buys + sells)
      : null;
  const ia = info?.data?.attributes ?? {};
  const { score, verdict, flags } = scoreReport({
    liq: num(pa.reserve_in_usd),
    age: ageDays(pa.pool_created_at ?? null),
    mint: ia.mint_authority ?? null,
    freeze: ia.freeze_authority ?? null,
    top10: num(ia.holders?.distribution_percentage?.top_10),
    chg24: num(pa.price_change_percentage?.h24),
    gt: num(ia.gt_score),
    sellShare,
  });
  const price = num(a.price_usd);
  const lines = [
    `Pre-Swap Check: ${a.name ?? "Unknown"} (${a.symbol ?? "???"})`,
    `Verdict: ${verdict} — risk ${score}/100`,
    price !== null
      ? `Price: $${price < 1 ? price.toFixed(6) : price.toFixed(2)}`
      : "Price: unknown",
    flags.length > 0
      ? `Red flags: ${flags.join("; ")}`
      : "No major red flags found.",
    "Full plain-language breakdown: open the Pre-Swap Token Check web app. Data by CoinGecko. Not financial advice.",
  ];
  return { type: "message", message: lines.join("\n") };
}

const ACTION_METADATA = {
  type: "action",
  icon: "https://coin-images.coingecko.com/coins/images/21629/large/solana.jpg",
  title: "Pre-Swap Token Check",
  description:
    "Paste a Solana token address and get a plain-language safety verdict (SAFE / BE CAREFUL / DANGEROUS) before you buy. Live data by CoinGecko. Read-only — no transaction, no funds move.",
  label: "Check this token",
  disabled: false,
  links: {
    actions: [
      {
        label: "Check this token",
        href: "/api/actions/check?address={address}",
        parameters: [
          { name: "address", label: "Solana token address", required: true },
        ],
      },
    ],
  },
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  if (req.method === "OPTIONS") {
    res.writeHead(200, HEADERS);
    res.end();
    return;
  }
  if (url.pathname === "/api/actions/check" && req.method === "GET") {
    send(res, 200, ACTION_METADATA);
    return;
  }
  if (url.pathname === "/api/actions/check" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => {
      body += c;
    });
    req.on("end", async () => {
      try {
        let address = url.searchParams.get("address") ?? "";
        if (body) {
          try {
            const parsed = JSON.parse(body);
            if (parsed?.data?.address) address = String(parsed.data.address);
          } catch {
            /* ignore malformed body; query param wins */
          }
        }
        address = address.trim();
        if (!ADDR_RE.test(address)) {
          send(res, 400, {
            type: "message",
            message:
              "That does not look like a Solana token address. Paste a 32–44 character token address.",
          });
          return;
        }
        const result = await checkToken(address);
        send(res, 200, result);
      } catch (e) {
        console.error(e);
        send(res, 200, {
          type: "message",
          message:
            "We could not reach the CoinGecko data service right now. Please try again in a moment — we will not guess the numbers.",
        });
      }
    });
    return;
  }
  if (url.pathname === "/actions.json" && req.method === "GET") {
    send(res, 200, {
      rules: [
        { pathPattern: "/api/actions/check", apiPath: "/api/actions/check" },
      ],
    });
    return;
  }
  send(res, 404, { error: "not found" });
});

server.listen(PORT, () => {
  console.log(
    `Pre-Swap Token Check Actions server on http://localhost:${PORT}`,
  );
  console.log(`  GET  /api/actions/check  (Action metadata)`);
  console.log(`  POST /api/actions/check  (run the check, message response)`);
  console.log(
    `Test: curl -X POST "http://localhost:${PORT}/api/actions/check?address=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" -H "Content-Type: application/json" -d '{"account":"11111111111111111111111111111111"}'`,
  );
});
