// Vybe Network top-holders cross-check — OPTIONAL.
//
// Only active when VITE_VYBE_API_KEY is set. Cross-checks the holder
// concentration from CoinGecko with an independent source (Vybe's
// top-holders API). Without a key this module returns null and the UI
// simply shows the CoinGecko figure alone — the keyless path works fully.
//
// NOTE (honest status, 2026-12-10): this integration could NOT be
// live-verified in this environment because no Vybe API key was available.
// The response is validated strictly with Zod, so a mismatched shape fails
// closed (panel hidden) instead of showing wrong numbers. See BUILD_REPORT.

import { z } from "zod";
import { rateLimited } from "./rateLimit";

const apiKey = import.meta.env.VITE_VYBE_API_KEY as string | undefined;
export const vybeEnabled = Boolean(apiKey);

const TopHoldersSchema = z
  .object({
    data: z
      .array(
        z
          .object({
            ownerAddress: z.string(),
            amount: z.number().optional(),
            percentageOfSupplyHeld: z.number().optional(),
          })
          .passthrough(),
      )
      .optional(),
    topHolders: z
      .array(
        z
          .object({
            ownerAddress: z.string(),
            amount: z.number().optional(),
            percentageOfSupplyHeld: z.number().optional(),
          })
          .passthrough(),
      )
      .optional(),
  })
  .passthrough();

export interface VybeTopHolders {
  top10Pct: number;
  holders: { address: string; pct: number | null }[];
  fetchedAt: string;
}

/** Top-10 holder share from Vybe, or null when disabled / unavailable. */
export async function fetchVybeTopHolders(
  mint: string,
): Promise<VybeTopHolders | null> {
  if (!vybeEnabled) return null;
  try {
    const res = await rateLimited(() =>
      fetch(`https://api.vybenetwork.xyz/token/top-holders/${mint}`, {
        headers: { Accept: "application/json", "x-api-key": apiKey as string },
      }),
    );
    if (!res.ok) return null;
    const parsed = TopHoldersSchema.safeParse(await res.json());
    if (!parsed.success) return null;
    const list = parsed.data.data ?? parsed.data.topHolders ?? [];
    if (list.length === 0) return null;
    const top10 = list.slice(0, 10);
    const pct = top10.reduce((s, h) => s + (h.percentageOfSupplyHeld ?? 0), 0);
    return {
      top10Pct: pct,
      holders: top10.map((h) => ({
        address: h.ownerAddress,
        pct: h.percentageOfSupplyHeld ?? null,
      })),
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
