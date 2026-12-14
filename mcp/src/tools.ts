// Tool definitions. All tools are read-only and none makes a payment.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import * as bazaar from "./bazaar.js";
import type { Resource } from "./bazaar.js";
import { grade, paymentOptions, parseChallenge } from "./grade.js";
import { networkMatches } from "./networks.js";
import { allow } from "./ratelimit.js";
import * as registry from "./registry.js";
import { FetchRefused, safeGet } from "./safe-fetch.js";
import { count } from "./stats.js";

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const SITE = "https://x402info.com";

function ok(data: object) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 1) }], structuredContent: data as Record<string, unknown> };
}
function fail(message: string, extra: object = {}) {
  const data = { error: message, ...extra };
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 1) }], structuredContent: data, isError: true };
}

const STOP = new Set("a an and api apis are for i in is me of on or that the to with which what find show any some x402 endpoint endpoints service services pay paid".split(" "));
const words = (q: string) => q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !STOP.has(w));

function cheapest(r: Resource) {
  const opts = bazaar.options(r);
  const priced = opts.filter((o) => o.price.usd !== null).sort((a, b) => a.price.usd! - b.price.usd!);
  return priced[0] ?? opts[0];
}
const isTestOnly = (r: Resource) => r.test_only;
const usdOf = (r: Resource) => r.min_usd ?? Infinity;

function summary(r: Resource) {
  const c = cheapest(r);
  return {
    url: r.url, description: r.description || null, method: r.method,
    price: c ? c.price.display : "no price given", price_usd: c?.price.usd ?? null,
    networks: r.networks, test_network_only: r.test_only,
    calls_last_30_days: r.calls_30d, unique_payers_last_30_days: r.payers_30d, last_called_at: r.last_called_at,
    last_updated: r.last_updated,
  };
}

function parseSince(since: string | undefined, defaultDays = 7): string | null {
  if (!since) return new Date(Date.now() - defaultDays * 864e5).toISOString();
  const d = new Date(since);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export function registerTools(server: McpServer, clientIp: string): void {
  server.registerTool("validate_endpoint", {
    title: "Validate an x402 endpoint",
    description: "Sends one unpaid request to a public URL and grades its HTTP 402 payment challenge against the x402 protocol, using the same nine checks as the x402info.com validator: status code, machine-readable challenge, payment options, network, amount, pay-to address, x402 version, CORS and an optional WWW-Authenticate hint. Returns a score out of 100, each check with its detail, and every payment option with a readable price and network. The request is a GET, or an empty-JSON POST for endpoints the Bazaar catalogue lists as POST. No payment is ever made. Only public http(s) hosts on ports 80, 443, 8080 or 8443 can be checked.",
    inputSchema: { url: z.string().min(8).max(600).describe("Full http(s) URL of the endpoint to check") },
    annotations: { title: "Validate an x402 endpoint", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async ({ url }) => {
    count("validate_endpoint");
    if (!allow(`ip:${clientIp}`, 10, 60_000) || !allow(`ip-day:${clientIp}`, 200, 864e5) || !allow("all", 120, 60_000))
      return fail("Too many checks in a short time. Try again in a minute.");
    try {
      // POST only for endpoints the catalogue lists as POST, so the tool can't be used to POST to arbitrary URLs.
      const method = bazaar.get(url)?.method?.toUpperCase() === "POST" ? "POST" : "GET";
      const r = await safeGet(url.trim(), method);
      const g = grade(r.status, r.headers, r.body);
      const keep = ["content-type", "payment-required", "x-payment-required", "www-authenticate", "access-control-allow-origin", "access-control-expose-headers"];
      return ok({
        url: url.trim(), final_url: r.url, redirects: r.redirects, reachable: true, status: r.status, latency_ms: r.latency_ms,
        ...g, response_headers: Object.fromEntries(keep.filter((k) => r.headers[k]).map((k) => [k, r.headers[k].length > 600 ? r.headers[k].slice(0, 600) + "…" : r.headers[k]])),
        body_preview: r.body.slice(0, 1200), body_truncated: r.truncated || r.body.length > 1200,
        checked_with: method === "POST" ? "one unpaid POST with an empty JSON body (the catalogue lists this endpoint as POST); no payment was made" : "one unpaid GET request; no payment was made",
        web_validator: `${SITE}/validator`,
      });
    } catch (e) {
      if (e instanceof FetchRefused) return fail(e.message, { url });
      return ok({ url: url.trim(), reachable: false, error: String((e as Error).message ?? e).slice(0, 300), score: 0, verdict: "Not reachable", checks: [] });
    }
  });

  server.registerTool("decode_challenge", {
    title: "Decode an x402 payment challenge",
    description: "Explains an x402 payment challenge without contacting any server: accepts the JSON body of a 402 response or the base64 value of its payment-required header, and returns each payment option with its network (and whether it is a test network), readable price, asset and pay-to address, plus the same compliance checks as validate_endpoint where they can be judged from the challenge alone.",
    inputSchema: { challenge: z.string().min(2).max(20000).describe("The 402 response body (JSON) or the payment-required header value (base64 or JSON)") },
    annotations: { title: "Decode an x402 challenge", ...READ },
  }, async ({ challenge }) => {
    count("decode_challenge");
    const text = challenge.trim();
    const asBody = parseChallenge(text, null);
    const parsed = asBody.challenge && (asBody.challenge.accepts || asBody.challenge.x402Version) ? asBody : parseChallenge("", text);
    if (!parsed.challenge) return fail("That is not a JSON challenge or a base64-encoded payment-required header.");
    const g = grade(402, {}, JSON.stringify(parsed.challenge));
    return ok({
      x402_version: g.x402_version, payment_options: paymentOptions(parsed.challenge),
      checks: g.checks.filter((c) => !/Returns HTTP 402|CORS|WWW-Authenticate/.test(c.label)),
      resource: parsed.challenge.resource ?? null, error: parsed.challenge.error ?? null, notes: g.notes,
    });
  });

  server.registerTool("search_endpoints", {
    title: "Search x402 endpoints",
    description: "Searches paid x402 APIs and resources listed in the Coinbase x402 Bazaar (about 50,000) and in the x402info.com registry, by keyword, network and maximum price. Each result has its URL, description, HTTP method, cheapest price, networks, whether it is test-network only, and real usage over the last 30 days (calls and unique payers). Sort by relevance, popularity, newest or price.",
    inputSchema: {
      query: z.string().max(200).optional().describe("Words describing what the API does, e.g. \"weather forecast\" or \"token prices\""),
      network: z.string().max(60).optional().describe("Network name or id, e.g. \"base\", \"solana\", \"polygon\", \"eip155:8453\""),
      max_price_usd: z.number().min(0).max(10000).optional().describe("Only include endpoints whose cheapest dollar price is at or below this"),
      include_test_networks: z.boolean().optional().describe("Include endpoints that only accept test-network payments (default false)"),
      sort: z.enum(["relevance", "popular", "newest", "cheapest"]).optional().describe("Default: relevance when there is a query, otherwise popular"),
      limit: z.number().int().min(1).max(25).optional().describe("Number of results, 1-25 (default 10)"),
    },
    annotations: { title: "Search x402 endpoints", ...READ },
  }, async ({ query, network, max_price_usd, include_test_networks, sort, limit }) => {
    count("search_endpoints");
    const st = bazaar.status();
    if (!st.resources) return fail("The x402 catalogue is still loading. Try again in a minute.");
    const q = query ? words(query) : [];
    const order = sort ?? (q.length ? "relevance" : "popular");
    const score = (r: Resource, all: boolean) => {
      if (!q.length) return 1;
      const d = r.description.toLowerCase(), u = r.url.toLowerCase();
      let s = 0, hit = 0;
      for (const w of q) { const m = (d.includes(w) ? 3 : 0) + (u.includes(w) ? 1 : 0); if (m) hit++; s += m; }
      return all && hit < q.length ? 0 : s;
    };
    const pass = (r: Resource) =>
      (include_test_networks || !isTestOnly(r)) &&
      (!network || r.raw.some((o) => networkMatches(o.network ?? "", network))) &&
      (max_price_usd === undefined || usdOf(r) <= max_price_usd);
    const run = (all: boolean) => {
      const out: { r: Resource; s: number }[] = [];
      for (const r of bazaar.all()) { if (!pass(r)) continue; const s = score(r, all); if (s > 0) out.push({ r, s }); }
      return out;
    };
    let hits = run(true);
    const partial = !hits.length && q.length > 1;
    if (partial) hits = run(false);
    const pop = (r: Resource) => r.calls_30d ?? -1;
    const cmp = {
      relevance: (a: typeof hits[0], b: typeof hits[0]) => b.s - a.s || pop(b.r) - pop(a.r),
      popular: (a: typeof hits[0], b: typeof hits[0]) => pop(b.r) - pop(a.r),
      newest: (a: typeof hits[0], b: typeof hits[0]) => (b.r.first_seen + (b.r.last_updated ?? "")).localeCompare(a.r.first_seen + (a.r.last_updated ?? "")),
      cheapest: (a: typeof hits[0], b: typeof hits[0]) => usdOf(a.r) - usdOf(b.r) || pop(b.r) - pop(a.r),
    }[order];
    hits.sort(cmp);
    let monitoredHits: object[] = [];
    try {
      monitoredHits = (await registry.monitored())
        .filter((m) => !q.length || q.some((w) => `${m.name} ${m.description ?? ""} ${m.url}`.toLowerCase().includes(w)))
        .map((m) => ({ name: m.name, url: m.url, description: m.description, category: m.category, price: m.price, network: m.network, uptime_24h: m.uptime_24h, last_checked_at: m.last_checked_at }));
    } catch { /* registry optional */ }
    return ok({
      total_matches: hits.length, matched: partial ? "any word (no endpoint matched every word)" : q.length ? "all words" : "filters only", sort: order,
      results: hits.slice(0, limit ?? 10).map((h) => summary(h.r)),
      x402info_registry: monitoredHits,
      catalogue: { ...st, browse: `${SITE}/marketplace` },
      note: "Prices are what each endpoint advertises; usage figures come from the Bazaar.",
    });
  });

  server.registerTool("get_endpoint", {
    title: "Get x402 endpoint details",
    description: "Full catalogue record for one x402 endpoint by URL: description, HTTP method, every payment option (network, test network or not, scheme, price, asset, pay-to address), input schema and output example where published, usage over the last 30 days, when it was first seen and last updated, and x402info.com uptime monitoring if it is in the registry.",
    inputSchema: { url: z.string().min(8).max(600).describe("The endpoint URL, as returned by search_endpoints") },
    annotations: { title: "Get endpoint details", ...READ },
  }, async ({ url }) => {
    count("get_endpoint");
    const r = bazaar.get(url);
    let mon: registry.Monitored | undefined;
    try { mon = (await registry.monitored()).find((m) => m.url === url.trim()); } catch { /* optional */ }
    if (!r && !mon) return fail("That URL is not in the Bazaar catalogue or the x402info registry. validate_endpoint can check it directly.", { url });
    return ok({
      ...(r ? { ...r, raw: undefined, min_usd: undefined, networks: r.networks, test_network_only: r.test_only, payment_options: bazaar.options(r) } : { url }),
      x402info_monitoring: mon ? { name: mon.name, category: mon.category, uptime_24h: mon.uptime_24h, last_status: mon.last_status, last_latency_ms: mon.last_latency_ms, last_checked_at: mon.last_checked_at, docs_url: mon.docs_url } : null,
    });
  });

  server.registerTool("whats_new", {
    title: "What changed in the x402 ecosystem",
    description: "Changes since a date: x402 endpoints added to or removed from the Bazaar catalogue, endpoints whose advertised price changed, and up/down changes for endpoints monitored by x402info.com. Optionally filtered by keyword. Changes are tracked from when x402info began keeping snapshots (given in the result) for up to 60 days.",
    inputSchema: {
      since: z.string().max(40).optional().describe("ISO date or date-time, e.g. 2026-12-01 (default: 7 days ago)"),
      kind: z.enum(["all", "added", "removed", "price_changed", "status"]).optional().describe("Only one kind of change (default all)"),
      query: z.string().max(200).optional().describe("Only changes whose URL or description contains these words"),
      limit: z.number().int().min(1).max(100).optional().describe("Maximum changes listed per kind (default 25)"),
    },
    annotations: { title: "What's new in x402", ...READ },
  }, async ({ since, kind, query, limit }) => {
    count("whats_new");
    const from = parseSince(since);
    if (!from) return fail("since must be a date like 2026-12-01.");
    const k = kind ?? "all", n = limit ?? 25, q = query ? words(query) : [];
    const match = (t: string) => !q.length || q.every((w) => t.toLowerCase().includes(w));
    const ch = bazaar.changesSince(from).filter((c) => match(`${c.url} ${c.description}`));
    const pick = (x: string) => (k === "all" || k === x) ? ch.filter((c) => c.kind === x) : [];
    const added = pick("added"), removed = pick("removed"), repriced = pick("price_changed");
    let status: registry.StatusChange[] = [];
    let statusError: string | undefined;
    if (k === "all" || k === "status") { try { status = (await registry.statusChanges(from)).filter((s) => match(`${s.url} ${s.endpoint}`)); } catch (e) { statusError = (e as Error).message; } }
    const st = bazaar.status();
    return ok({
      since: from, tracking_since: st.tracking_changes_since,
      counts: { added: added.length, removed: removed.length, price_changed: repriced.length, status_changes: status.length },
      added: added.slice(-n).reverse().map((c) => ({ at: c.at, url: c.url, description: c.description, ...(bazaar.get(c.url) ? { price: summary(bazaar.get(c.url)!).price, networks: summary(bazaar.get(c.url)!).networks } : {}) })),
      removed: removed.slice(-n).reverse(),
      price_changed: repriced.slice(-n).reverse(),
      status_changes: status.slice(-n).reverse(),
      ...(statusError ? { status_error: statusError } : {}),
      note: st.tracking_changes_since && from < st.tracking_changes_since ? `Changes before ${st.tracking_changes_since} were not tracked.` : undefined,
    });
  });

  server.registerTool("monitored_endpoints", {
    title: "x402info monitored endpoints",
    description: "Endpoints in the x402info.com registry, which checks each one around the clock: name, URL, category, advertised price and network, whether it returns HTTP 402, last status code and latency, uptime over the last 24 hours and when it was last checked.",
    inputSchema: {},
    annotations: { title: "Monitored endpoints", ...READ },
  }, async () => {
    count("monitored_endpoints");
    try {
      const rows = await registry.monitored();
      return ok({ count: rows.length, endpoints: rows, registry_url: `${SITE}/registry`, submit: `${SITE}/registry` });
    } catch (e) { return fail(`The x402info registry is unavailable: ${(e as Error).message}`); }
  });

  server.registerTool("ecosystem_stats", {
    title: "x402 ecosystem statistics",
    description: "Snapshot of the x402 ecosystem from the Bazaar catalogue: number of listed resources, how many accept each network, how many are test-network only, the spread of dollar prices (median and quartiles), the most-used endpoints over the last 30 days, and how many were added, removed or repriced in the last 7 days.",
    inputSchema: {},
    annotations: { title: "Ecosystem statistics", ...READ },
  }, async () => {
    count("ecosystem_stats");
    const st = bazaar.status();
    if (!st.resources) return fail("The x402 catalogue is still loading. Try again in a minute.");
    const byNet = new Map<string, number>(); const prices: number[] = []; let testOnly = 0; const list: Resource[] = [];
    for (const r of bazaar.all()) {
      list.push(r);
      if (isTestOnly(r)) testOnly++;
      for (const n of r.networks) byNet.set(n, (byNet.get(n) ?? 0) + 1);
      if (r.min_usd !== null) prices.push(r.min_usd);
    }
    prices.sort((a, b) => a - b);
    const qt = (p: number) => prices.length ? prices[Math.min(prices.length - 1, Math.floor(p * prices.length))] : null;
    const week = bazaar.changesSince(new Date(Date.now() - 7 * 864e5).toISOString());
    return ok({
      catalogue: st, resources: st.resources, test_network_only: testOnly,
      by_network: [...byNet.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([network, resources]) => ({ network, resources })),
      dollar_prices: { priced_in_usd_stablecoins: prices.length, p25: qt(0.25), median: qt(0.5), p75: qt(0.75), p95: qt(0.95) },
      most_used_last_30_days: list.filter((r) => r.calls_30d).sort((a, b) => b.calls_30d! - a.calls_30d!).slice(0, 10).map(summary),
      last_7_days: { added: week.filter((c) => c.kind === "added").length, removed: week.filter((c) => c.kind === "removed").length, price_changed: week.filter((c) => c.kind === "price_changed").length },
    });
  });
}
