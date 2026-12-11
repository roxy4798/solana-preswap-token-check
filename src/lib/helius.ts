// Helius DAS (Digital Asset Standard) enrichment — OPTIONAL.
//
// Only active when VITE_HELIUS_API_KEY is set. Uses the official
// `helius-sdk` (createHelius + DAS getAsset) to cross-check the token's
// onchain metadata: name/symbol, supply, mint & freeze authority, and
// whether the metadata is mutable. Without a key this module returns null
// and the UI simply hides the panel — the core verdict never depends on
// Helius. No key is ever committed; see .env.example.

import { createHelius } from "helius-sdk";
import { z } from "zod";

const apiKey = import.meta.env.VITE_HELIUS_API_KEY as string | undefined;
export const heliusEnabled = Boolean(apiKey);

let client: ReturnType<typeof createHelius> | null = null;
function getClient() {
  if (!client) client = createHelius({ apiKey: apiKey as string });
  return client;
}

const AssetSchema = z
  .object({
    id: z.string(),
    content: z
      .object({
        metadata: z
          .object({
            name: z.string().optional(),
            symbol: z.string().optional(),
          })
          .passthrough()
          .optional(),
        links: z
          .object({ image: z.string().optional() })
          .passthrough()
          .optional(),
      })
      .passthrough()
      .optional(),
    token_info: z
      .object({
        supply: z.number().optional(),
        decimals: z.number().optional(),
        mint_authority: z.string().nullable().optional(),
        freeze_authority: z.string().nullable().optional(),
        token_program: z.string().optional(),
      })
      .passthrough()
      .optional(),
    authorities: z
      .array(
        z
          .object({
            address: z.string(),
            scopes: z.array(z.string()),
          })
          .passthrough(),
      )
      .optional(),
    mutable: z.boolean().optional(),
  })
  .passthrough();

export interface HeliusAsset {
  name: string | null;
  symbol: string | null;
  supply: number | null;
  decimals: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  mutable: boolean | null;
  fetchedAt: string;
}

/** DAS getAsset for a token mint. Returns null when disabled or on any error. */
export async function fetchHeliusAsset(
  mint: string,
): Promise<HeliusAsset | null> {
  if (!heliusEnabled) return null;
  try {
    const raw = await getClient().getAsset({ id: mint });
    const parsed = AssetSchema.safeParse(raw);
    if (!parsed.success) return null;
    const a = parsed.data;
    return {
      name: a.content?.metadata?.name ?? null,
      symbol: a.content?.metadata?.symbol ?? null,
      supply: a.token_info?.supply ?? null,
      decimals: a.token_info?.decimals ?? null,
      mintAuthority: a.token_info?.mint_authority ?? null,
      freezeAuthority: a.token_info?.freeze_authority ?? null,
      mutable: typeof a.mutable === "boolean" ? a.mutable : null,
      fetchedAt: new Date().toISOString(),
    };
  } catch (e) {
    console.warn("Helius DAS lookup failed:", e);
    return null;
  }
}
