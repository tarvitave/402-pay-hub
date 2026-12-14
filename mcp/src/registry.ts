// x402info's own registry: endpoints it monitors, with uptime from its health checks.
// Read through the site's public API with the public (anon) key. Only named, public columns are requested;
// never select("*"), because the table also stores the submitter's email.
const API = (process.env.X402INFO_API ?? "https://api.x402info.com").replace(/\/$/, "");
const KEY = process.env.X402INFO_ANON_KEY ?? "";
const COLUMNS = "id,name,url,description,category,price,currency,network,docs_url,supports_402,last_status,last_latency_ms,last_checked_at,uptime_24h,created_at";

export interface Monitored {
  id: string; name: string; url: string; description: string | null; category: string; price: string | null; currency: string | null;
  network: string | null; docs_url: string | null; supports_402: boolean | null; last_status: number | null;
  last_latency_ms: number | null; last_checked_at: string | null; uptime_24h: number | null; created_at: string;
}

async function rest<T>(path: string): Promise<T> {
  if (!KEY) throw new Error("x402info registry is not configured");
  const res = await fetch(`${API}/rest/v1/${path}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`x402info registry returned HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

let cache: { at: number; rows: Monitored[] } | null = null;

export async function monitored(): Promise<Monitored[]> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.rows;
  const rows = await rest<Monitored[]>(`x402_endpoints?select=${COLUMNS}&order=name`);
  cache = { at: Date.now(), rows };
  return rows;
}

export interface StatusChange { at: string; endpoint: string; url: string; from: string; to: string }

/** Up/down and status-code changes for monitored endpoints since a time, from the health-check history. */
export async function statusChanges(since: string): Promise<StatusChange[]> {
  const eps = await monitored();
  const out: StatusChange[] = [];
  for (const ep of eps) {
    const checks = await rest<{ ok: boolean; status_code: number | null; created_at: string }[]>(
      `endpoint_health_checks?select=ok,status_code,created_at&endpoint_id=eq.${encodeURIComponent(ep.id)}&created_at=gte.${encodeURIComponent(since)}&order=created_at.asc&limit=5000`);
    const label = (c: { ok: boolean; status_code: number | null }) => `${c.ok ? "up" : "down"} (HTTP ${c.status_code ?? "no response"})`;
    for (let i = 1; i < checks.length; i++) {
      if (checks[i].ok !== checks[i - 1].ok || checks[i].status_code !== checks[i - 1].status_code)
        out.push({ at: checks[i].created_at, endpoint: ep.name, url: ep.url, from: label(checks[i - 1]), to: label(checks[i]) });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}
