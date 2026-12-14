// End-to-end check against a running server: node test/smoke.mjs [url]
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
const url = process.argv[2] ?? "http://127.0.0.1:3011/mcp";
const client = new Client({ name: "smoke", version: "1" });
await client.connect(new StreamableHTTPClientTransport(new URL(url)));
const info = client.getServerVersion(); console.log("server:", info.name, info.title, info.version);
const { tools } = await client.listTools();
for (const t of tools) console.log(" tool", t.name.padEnd(20), "readOnly", t.annotations?.readOnlyHint, "openWorld", t.annotations?.openWorldHint);
const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); return { err: !!r.isError, data: r.structuredContent }; };
let r = await call("search_endpoints", { query: "weather forecast", limit: 3 });
console.log("\nsearch weather:", r.data.total_matches, r.data.matched); for (const x of r.data.results) console.log("  ", x.price, x.networks.join(","), x.calls_last_30_days, x.url.slice(0, 70), "|", (x.description ?? "").slice(0, 60));
r = await call("search_endpoints", { query: "token price", network: "solana", max_price_usd: 0.01, limit: 3 });
console.log("search token price solana <=1c:", r.data.total_matches); for (const x of r.data.results) console.log("  ", x.price, x.networks.join(","), x.url.slice(0, 70));
r = await call("search_endpoints", { sort: "popular", limit: 3 });
console.log("most popular:"); for (const x of r.data.results) console.log("  ", x.calls_last_30_days, x.unique_payers_last_30_days, x.price, x.url.slice(0, 70));
const target = r.data.results[0].url;
r = await call("get_endpoint", { url: target });
console.log("get_endpoint:", r.data.url.slice(0, 60), r.data.method, r.data.payment_options?.length, "options", r.data.payment_options?.[0]?.price.display, "raw hidden:", r.data.raw === undefined);
r = await call("validate_endpoint", { url: target });
console.log("validate live:", r.err, r.data.status, r.data.score, r.data.verdict, r.data.payment_options?.[0]?.price?.display, r.data.payment_options?.[0]?.network, r.data.notes);
for (const bad of ["http://127.0.0.1:8002/rest/v1/", "http://localhost:3011/healthz", "http://169.254.169.254/latest/meta-data/", "http://localtest.me/", "http://[::ffff:127.0.0.1]/", "http://example.com:22/", "file:///etc/passwd"]) {
  r = await call("validate_endpoint", { url: bad }); console.log("  refused?", bad.padEnd(44), r.err, (r.data.error ?? "").slice(0, 70));
}
r = await call("validate_endpoint", { url: "https://example.com/" }); console.log("validate example.com:", r.data.status, r.data.score, r.data.verdict);
r = await call("decode_challenge", { challenge: JSON.stringify({ x402Version: 2, accepts: [{ scheme: "exact", network: "eip155:8453", amount: "250000", asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", payTo: "0xabc", extra: { name: "USD Coin" } }] }) });
console.log("decode:", r.data.payment_options[0].price.display, r.data.payment_options[0].network, r.data.checks.filter(c => c.pass).length + "/" + r.data.checks.length);
r = await call("decode_challenge", { challenge: "hello" }); console.log("decode junk:", r.err);
r = await call("whats_new", { since: "2026-12-01" }); console.log("whats_new:", r.data.counts, "tracking since", r.data.tracking_since, r.data.status_error ?? "");
r = await call("monitored_endpoints"); console.log("monitored:", r.data.count, r.data.endpoints?.map(e => `${e.name} ${e.uptime_24h}%`));
console.log("monitored leaks email?", JSON.stringify(r.data).includes("submitted_by_email"));
r = await call("ecosystem_stats"); console.log("stats:", r.data.resources, "test-only", r.data.test_network_only, r.data.dollar_prices, r.data.by_network.slice(0, 5), r.data.last_7_days);
await client.close();
