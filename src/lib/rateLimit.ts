// Tiny rate-limit layer in front of all third-party data calls.
//
// The free tiers we use are low: keyless GeckoTerminal is documented at
// roughly 10 calls/min per IP (CoinGecko's free onchain tier is 30/min),
// and public Jupiter endpoints are per-IP limited too. One token check
// fans out to several endpoints (token, info, trades, OHLCV), so a few
// checks in quick succession from one IP — e.g. a shared CI runner IP, or
// a user tapping through the examples — can legitimately hit HTTP 429
// even though every individual check is well within the limit.
//
// Two defences, both real app behaviour (not test-only):
//  1. `rateLimited` serializes outgoing calls with a minimum gap, so a
//     single "Check this token" can never burst.
//  2. `rateLimitedFetch` retries 429 / 5xx / network failures with
//     bounded backoff (honouring Retry-After when the service sends one),
//     so a transient rate-limit window delays the verdict instead of
//     failing it. Non-transient answers (e.g. 404) are returned at once,
//     and after the last retry the real error is surfaced unchanged —
//     the UI still shows an honest error, never invented numbers.
// TanStack Query adds a third layer: 60s staleTime per token address,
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

/**
 * Backoff between retries. The keyless limit is a per-minute window, so
 * the waits add up to 50s: long enough for the window to roll over, short
 * enough that a genuinely down service still errors within a minute.
 */
export const BACKOFF_MS: readonly number[] = [5_000, 15_000, 30_000];

/** Retry-After as milliseconds (delta-seconds or HTTP date), capped at 60s. */
function retryAfterMs(res: Response): number | null {
  const raw = res.headers.get("retry-after");
  if (!raw) return null;
  const seconds = Number(raw);
  const ms = Number.isFinite(seconds)
    ? seconds * 1_000
    : Date.parse(raw) - Date.now();
  return Number.isFinite(ms) && ms > 0 ? Math.min(ms, 60_000) : null;
}

/**
 * fetch() through the serialized queue, retrying transient failures
 * (HTTP 429, 5xx, or a thrown network error) with bounded backoff.
 * The sleep happens OUTSIDE the queue, so other calls are not blocked
 * while this one waits out a rate-limit window. `backoffMs` is injectable
 * only so unit tests can use millisecond waits instead of seconds.
 */
export async function rateLimitedFetch(
  url: string,
  init: RequestInit = {},
  backoffMs: readonly number[] = BACKOFF_MS,
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const lastAttempt = attempt >= backoffMs.length;
    try {
      const res = await rateLimited(() => fetch(url, init));
      if ((res.status !== 429 && res.status < 500) || lastAttempt) return res;
      const wait = retryAfterMs(res) ?? backoffMs[attempt];
      await new Promise((r) => setTimeout(r, wait));
    } catch (err) {
      if (lastAttempt) throw err;
      await new Promise((r) => setTimeout(r, backoffMs[attempt]));
    }
  }
}
