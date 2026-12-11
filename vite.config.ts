import react from "@vitejs/plugin-react";
import { ProxyAgent, fetch as undiciFetch } from "undici";
import { defineConfig, type Plugin } from "vite";

// Dev-only same-origin API proxy (used ONLY when `import.meta.env.DEV`).
//
// Why it exists: a browser launched inside this VM cannot reach the public
// internet directly — direct egress is blocked (curl → 000) and the egress
// proxy rejects the browser's CONNECT tunnels. Node, however, can reach the
// internet through the HTTPS_PROXY egress proxy. The dev server therefore
// forwards the app's API calls with Node's fetch through an undici
// ProxyAgent, so `npm run dev` works for local testing, screenshots and
// video capture. Production builds call the APIs directly — real users'
// browsers have normal internet access — and the data layer keeps the
// official CoinGecko SDK as its primary client there.
//
// The proxy URL comes from the environment, never hardcoded.
const upstreamProxy = process.env.HTTPS_PROXY || process.env.https_proxy || "";
const dispatcher = upstreamProxy ? new ProxyAgent(upstreamProxy) : undefined;

const API_TARGETS: Record<string, string> = {
  "/_gt/": "https://api.geckoterminal.com/",
  "/_cg/": "https://api.coingecko.com/",
  "/_jup/": "https://lite-api.jup.ag/",
};

function devApiProxy(): Plugin {
  return {
    name: "dev-api-proxy",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url) return next();
        for (const [prefix, target] of Object.entries(API_TARGETS)) {
          if (!req.url.startsWith(prefix)) continue;
          try {
            // NOTE: use undici's own fetch (not Node's global fetch) — the
            // global fetch is Node's internal undici and rejects a
            // separately-installed ProxyAgent ("invalid onRequestStart").
            const r = await undiciFetch(target + req.url.slice(prefix.length), {
              dispatcher,
              headers: { accept: "application/json" },
            });
            res.statusCode = r.status;
            r.headers.forEach((value, key) => {
              const k = key.toLowerCase();
              if (
                k === "content-length" ||
                k === "content-encoding" ||
                k === "transfer-encoding" ||
                k === "connection"
              )
                return;
              res.setHeader(key, value);
            });
            res.end(Buffer.from(await r.arrayBuffer()));
          } catch (err) {
            res.statusCode = 502;
            res.end(
              `dev proxy error: ${err instanceof Error ? err.message : String(err)}`,
            );
          }
          return;
        }
        next();
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), devApiProxy()],
});
