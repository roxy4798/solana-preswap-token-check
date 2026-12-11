// Solana holding check — reads the connected wallet's token accounts
// directly from Solana mainnet via @solana/web3.js (public RPC, no key).
// This is read-only: it never asks the wallet to sign anything and the app
// never executes a swap. Pattern follows the Solana Agent Kit guidance of
// using the wallet-adapter for embedded wallets in a browser app.

import { Connection, PublicKey } from "@solana/web3.js";

const RPC_URL =
  (import.meta.env.VITE_SOLANA_RPC_URL as string | undefined) ||
  "https://api.mainnet-beta.solana.com";

let connection: Connection | null = null;
export function getConnection(): Connection {
  if (!connection) connection = new Connection(RPC_URL, "confirmed");
  return connection;
}

export interface Holding {
  balance: number;
  decimals: number;
}

/** Returns the wallet's balance of `mint` (0 if it holds none), or null on error. */
export async function fetchHolding(
  walletAddress: string,
  mint: string,
): Promise<Holding | null> {
  try {
    const owner = new PublicKey(walletAddress);
    const mintKey = new PublicKey(mint);
    const accounts = await getConnection().getParsedTokenAccountsByOwner(
      owner,
      { mint: mintKey },
    );
    let total = 0;
    let decimals = 0;
    for (const { account } of accounts.value) {
      const parsed = account.data.parsed as {
        info?: { tokenAmount?: { uiAmount?: number; decimals?: number } };
      };
      const amt = parsed.info?.tokenAmount;
      if (amt?.uiAmount) {
        total += amt.uiAmount;
        decimals = amt.decimals ?? 0;
      }
    }
    return { balance: total, decimals };
  } catch (e) {
    console.warn("Holding check failed:", e);
    return null;
  }
}
