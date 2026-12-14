// A searchable copy of the Coinbase x402 Bazaar discovery catalogue, refreshed every few hours.
// The Bazaar API has no search, only paging, so the whole catalogue (about 51,000 resources) is fetched
// 1,000 at a time and kept in memory. Each refresh is compared with the previous snapshot to record what
// was added, removed or repriced; that log answers "what's new since <date>".
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { network, price, type Price } from "./networks.js";

const API = process.env.BAZAAR_URL ?? "https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources";
const PAGE = 1000;
const DATA_DIR = process.env.DATA_DIR ?? "";
const CHANGE_DAYS = 60;

export interface Option { network: string; network_id: string; testnet: boolean | null; scheme: string | null; price: Price; pay_to: string | null }
/** A payment option as stored: only the raw fields (about 51,000 resources are kept in memory). */
interface RawOption { network?: string; amount?: string; asset?: string; name?: string; scheme?: string; payTo?: string }
export interface Resource {
  url: string; description: string; method: string | null; x402_version: number | null; last_updated: string | null;
  first_seen: string; calls_30d: number | null; payers_30d: number | null; last_called_at: string | null;
  raw: RawOption[];
  /** Precomputed for search and filters. */
  min_usd: number | null; networks: string[]; test_only: boolean;
  input_schema?: unknown; output_example?: unknown;
}

const asAccept = (o: RawOption) => ({ network: o.network, amount: o.amount, asset: o.asset, scheme: o.scheme, payTo: o.payTo, extra: o.name ? { name: o.name } : undefined });

/** Readable payment options for one resource. */
export function options(r: Resource): Option[] {
  return r.raw.map((o) => {
    const n = network(o.network);
    return { network: n.name, network_id: n.id, testnet: n.testnet, scheme: o.scheme ?? null, price: price(asAccept(o)), pay_to: o.payTo ?? null };
  });
}
export interface Change { at: string; kind: "added" | "removed" | "price_changed"; url: string; description: string; from?: string; to?: string }

let resources = new Map<string, Resource>();
let changes: Change[] = [];
let refreshedAt: string | null = null;
let refreshing = false;
let lastError: string | null = null;

// Many option fields repeat across thousands of resources (token addresses, networks, pay-to addresses);
// keeping one copy of each string roughly halves memory.
const pool = new Map<string, string>();
function intern<T extends string | undefined>(s: T): T {
  if (s === undefined) return s;
  const held = pool.get(s);
  if (held !== undefined) return held as T;
  pool.set(s, s);
  return s;
}

const clip = (v: unknown, n: number) => { const s = JSON.stringify(v ?? null); return s.length > n ? { truncated: true, preview: s.slice(0, n) } : v; };

function normalise(item: Record<string, any>, firstSeen: string): Resource | null {
  const url = String(item.resource ?? item.url ?? "").trim();
  if (!/^https?:\/\//i.test(url)) return null;
  const accepts: Record<string, any>[] = Array.isArray(item.accepts) ? item.accepts : [];
  const info = item.extensions?.bazaar?.info ?? {};
  const desc = String(item.description ?? accepts.find((a) => a?.description)?.description ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const str = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : intern(String(v).slice(0, 120)));
  const raw: RawOption[] = accepts.slice(0, 8).map((a) => ({
    network: str(a?.network), amount: str(a?.amount ?? a?.maxAmountRequired), asset: str(a?.asset),
    name: str(a?.extra?.name), scheme: str(a?.scheme), payTo: str(a?.payTo),
  }));
  const r: Resource = {
    url, description: desc, method: info?.input?.method ? intern(String(info.input.method)) : null, x402_version: Number(item.x402Version) || null,
    last_updated: item.lastUpdated ?? null, first_seen: firstSeen,
    calls_30d: item.quality?.l30DaysTotalCalls ?? null, payers_30d: item.quality?.l30DaysUniquePayers ?? null,
    last_called_at: item.quality?.lastCalledAt ?? null,
    raw, min_usd: null, networks: [], test_only: false,
    input_schema: clip(info?.input, 500), output_example: clip(info?.output?.example, 250),
  };
  const opts = options(r);
  const usd = opts.map((o) => o.price.usd).filter((u): u is number => u !== null);
  r.min_usd = usd.length ? Math.min(...usd) : null;
  r.networks = [...new Set(opts.map((o) => intern(o.network)!))];
  r.test_only = opts.length > 0 && opts.every((o) => o.testnet === true);
  return r;
}

const priceKey = (r: Resource) => r.raw.map((o) => `${network(o.network).name}:${price(asAccept(o)).display}`).sort().join(" | ");

async function fetchPage(offset: number): Promise<{ items: Record<string, any>[]; total: number }> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${API}?limit=${PAGE}&offset=${offset}`, { headers: { Accept: "application/json", "User-Agent": "x402info-mcp/1.0 (+https://x402info.com)" }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`Bazaar returned HTTP ${res.status}`);
      const data = await res.json() as { items?: Record<string, any>[]; pagination?: { total?: number } };
      return { items: data.items ?? [], total: data.pagination?.total ?? 0 };
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}

/** Fetch the whole catalogue; keeps the previous copy if anything fails. */
export async function refresh(): Promise<void> {
  if (refreshing) return;
  refreshing = true;
  pool.clear();  // rebuilt during this refresh, so strings from removed resources are not kept forever
  const now = new Date().toISOString();
  try {
    const next = new Map<string, Resource>();
    let offset = 0, total = Infinity;
    while (offset < total && offset < 200_000) {
      const page = await fetchPage(offset);
      total = page.total || 0;
      for (const item of page.items) {
        const prev = resources.get(String(item.resource ?? ""));
        const r = normalise(item, prev?.first_seen ?? now);
        if (r) next.set(r.url, r);
      }
      if (!page.items.length) break;
      offset += PAGE;
    }
    if (next.size < Math.max(100, resources.size * 0.5)) throw new Error(`refresh returned only ${next.size} resources; keeping the previous copy`);
    if (resources.size) {  // the first load is a baseline, not a flood of "added"
      for (const [url, r] of next) {
        const old = resources.get(url);
        if (!old) changes.push({ at: now, kind: "added", url, description: r.description });
        else if (priceKey(old) !== priceKey(r)) changes.push({ at: now, kind: "price_changed", url, description: r.description, from: priceKey(old), to: priceKey(r) });
      }
      for (const [url, r] of resources) if (!next.has(url)) changes.push({ at: now, kind: "removed", url, description: r.description });
    }
    const cutoff = new Date(Date.now() - CHANGE_DAYS * 864e5).toISOString();
    changes = changes.filter((c) => c.at >= cutoff).slice(-100_000);
    resources = next; refreshedAt = now; lastError = null;
    save();
  } catch (e) {
    lastError = (e as Error).message;
    console.error("bazaar refresh failed:", lastError);
  } finally {
    refreshing = false;
  }
}

function save() {
  if (!DATA_DIR) return;
  mkdirSync(DATA_DIR, { recursive: true });
  const write = (name: string, v: unknown) => { const p = join(DATA_DIR, name); writeFileSync(p + ".tmp", JSON.stringify(v)); renameSync(p + ".tmp", p); };
  write("bazaar.json", { refreshed_at: refreshedAt, resources: [...resources.values()] });
  write("changes.json", changes);
}

/** Load the last snapshot so the server can answer immediately after a restart. */
export function load(): void {
  if (!DATA_DIR) return;
  try { const d = JSON.parse(readFileSync(join(DATA_DIR, "bazaar.json"), "utf8")); resources = new Map((d.resources as Resource[]).filter((r) => Array.isArray(r.raw)).map((r) => [r.url, r])); refreshedAt = d.refreshed_at; } catch { /* none yet */ }
  try { changes = JSON.parse(readFileSync(join(DATA_DIR, "changes.json"), "utf8")); } catch { /* none yet */ }
}

export const status = () => ({ resources: resources.size, refreshed_at: refreshedAt, tracking_changes_since: changes[0]?.at ?? refreshedAt, last_error: lastError, source: "Coinbase x402 Bazaar discovery API" });
export const all = () => resources.values();
export const get = (url: string) => resources.get(url.trim()) ?? resources.get(url.trim().replace(/\/$/, ""));
export const changesSince = (since: string) => changes.filter((c) => c.at >= since);
