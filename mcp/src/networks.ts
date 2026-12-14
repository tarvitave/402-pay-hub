// Human names for x402 networks (v1 names and v2 CAIP-2 ids) and readable prices from atomic amounts.

interface Net { name: string; testnet: boolean }
const NETWORKS: Record<string, Net> = {
  "base": { name: "Base", testnet: false }, "eip155:8453": { name: "Base", testnet: false },
  "base-sepolia": { name: "Base Sepolia", testnet: true }, "eip155:84532": { name: "Base Sepolia", testnet: true },
  "ethereum": { name: "Ethereum", testnet: false }, "eip155:1": { name: "Ethereum", testnet: false },
  "sepolia": { name: "Ethereum Sepolia", testnet: true }, "eip155:11155111": { name: "Ethereum Sepolia", testnet: true },
  "polygon": { name: "Polygon", testnet: false }, "eip155:137": { name: "Polygon", testnet: false },
  "polygon-amoy": { name: "Polygon Amoy", testnet: true }, "eip155:80002": { name: "Polygon Amoy", testnet: true },
  "avalanche": { name: "Avalanche", testnet: false }, "eip155:43114": { name: "Avalanche", testnet: false },
  "avalanche-fuji": { name: "Avalanche Fuji", testnet: true }, "eip155:43113": { name: "Avalanche Fuji", testnet: true },
  "arbitrum": { name: "Arbitrum", testnet: false }, "eip155:42161": { name: "Arbitrum", testnet: false },
  "optimism": { name: "Optimism", testnet: false }, "eip155:10": { name: "Optimism", testnet: false },
  "sei": { name: "Sei", testnet: false }, "eip155:1329": { name: "Sei", testnet: false },
  "sei-testnet": { name: "Sei testnet", testnet: true }, "eip155:1328": { name: "Sei testnet", testnet: true },
  "iotex": { name: "IoTeX", testnet: false }, "eip155:4689": { name: "IoTeX", testnet: false },
  "xlayer": { name: "X Layer", testnet: false }, "eip155:196": { name: "X Layer", testnet: false },
  "peaq": { name: "peaq", testnet: false }, "eip155:3338": { name: "peaq", testnet: false },
  "solana": { name: "Solana", testnet: false }, "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp": { name: "Solana", testnet: false },
  "solana-devnet": { name: "Solana devnet", testnet: true }, "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1": { name: "Solana devnet", testnet: true },
  "solana:4uhcVJyU9pJkvQyS88uRDiswHXSCkY3z": { name: "Solana testnet", testnet: true },
  "bsc": { name: "BNB Chain", testnet: false }, "eip155:56": { name: "BNB Chain", testnet: false },
  "monad": { name: "Monad", testnet: false }, "eip155:143": { name: "Monad", testnet: false },
  "eip155:480": { name: "World Chain", testnet: false }, "xrpl:0": { name: "XRP Ledger", testnet: false }, "xrpl:1": { name: "XRP Ledger testnet", testnet: true },
};

export function network(id: unknown): { id: string; name: string; testnet: boolean | null } {
  const raw = String(id ?? "").trim();
  const known = NETWORKS[raw.toLowerCase()] ?? NETWORKS[raw];
  if (known) return { id: raw, ...known };
  const t = /(sepolia|testnet|devnet|fuji|amoy|goerli|holesky)/i.test(raw);
  return { id: raw, name: raw || "unknown", testnet: t ? true : null };
}

/** Simple names users type ("base", "solana", "polygon") matched against an endpoint's network. */
export function networkMatches(id: string, wanted: string): boolean {
  const n = network(id); const w = wanted.trim().toLowerCase();
  return n.id.toLowerCase() === w || n.name.toLowerCase() === w.replace(/-/g, " ");
}

// USDC and USDT use 6 decimals on every chain here except BNB Chain (18), so prices are only converted to
// dollars for those tokens off BNB Chain. Other assets are shown as raw atomic amounts rather than guessed.
const USD_SIX_DECIMALS = /^(usd coin|usdc|usd₮0|usdt0|usdt|tether usd)$/i;
const KNOWN_USDC = new Set([
  "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "0x036cbd53842c5426634e7929541ec2318f3dcf7e",
  "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359", "0xb97ef9ef8734c71904d8002f8b6bc66dd9c48a6e",
  "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", "0x1c7d4b196cb0c7b01d743fbc6116a902379c7238",
  "epjfwdd5aufqssqem2qn1xzybapc8g4weggkzwytdt1v", "4zmmc9srt5ri5x14gagxhahii3gnpaeerypjgzjdncdu",
]);

/** $2.50, $0.25, $0.025, $0.001, $0.0000015: whole cents shown above $1, small prices to two significant figures. */
function dollars(usd: number): string {
  if (usd === 0) return "0";
  if (usd >= 1) return usd.toFixed(2);
  if (usd >= 0.01) return usd.toFixed(3).replace(/(\.\d\d)0$/, "$1");
  return String(Number(usd.toPrecision(2)));
}

export interface Price { amount_atomic: string | null; asset: string | null; asset_name: string | null; usd: number | null; display: string }

/** Readable price for one x402 payment option (v1 maxAmountRequired or v2 amount). */
export function price(accept: Record<string, any> | undefined): Price {
  const amount = accept?.amount ?? accept?.maxAmountRequired ?? null;
  const asset = accept?.asset ? String(accept.asset) : null;
  const assetName = accept?.extra?.name ? String(accept.extra.name) : null;
  const decimals = Number.isInteger(accept?.extra?.decimals) ? Number(accept!.extra.decimals) : null;
  const bnb = network(accept?.network).name === "BNB Chain";
  const stable = !bnb && ((assetName && USD_SIX_DECIMALS.test(assetName.trim())) || (asset && KNOWN_USDC.has(asset.toLowerCase())));
  let usd: number | null = null;
  if (amount !== null && /^\d+$/.test(String(amount)) && stable) usd = Number(amount) / 10 ** (decimals ?? 6);
  const display = usd !== null ? `$${dollars(usd)}`
    : amount !== null ? `${amount} atomic units of ${assetName ?? asset ?? "an unknown asset"}` : "no price given";
  return { amount_atomic: amount === null ? null : String(amount), asset, asset_name: assetName ?? (stable ? "USDC" : null), usd, display };
}
