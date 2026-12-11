// Tiny rate-limit layer in front of all third-party data calls.
//
// The free tiers we use are low (CoinGecko Demo ~5–15 calls/min, public
// GeckoTerminal/Jupiter endpoints are per-IP limited). This serializes
// outgoing calls and enforces a minimum gap so a single "Check this token"
// (which fans out to several endpoints) can never burst the limits.
// TanStack Query adds a second layer: 60s staleTime per token address,
// so repeat checks of the same token are served from cache.

const MIN_GAP_MS = 1_200;

let lastCallAt = 0;
let chain: Promise<unknown> = Promise.resolve();

export function rateLimited<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    const now = Date.now();
    const wait = MIN_GAP_MS - (now - lastCallAt);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCallAt = Date.now();
    return fn();
  });
  // Keep the chain alive even if this call fails.
  chain = run.catch(() => undefined);
  return run;
}
