# x402info MCP server

A public, read-only MCP server (Streamable HTTP, stateless, no login) for the x402 payment protocol.
It never makes a payment. Planned address: `https://mcp.x402info.com/mcp` (test address until DNS:
`https://x402info-mcp.178-104-232-190.sslip.io/mcp`).

## Tools
| Tool | What it does | Network access |
|---|---|---|
| `validate_endpoint` | Grades a live endpoint's 402 challenge with the same nine checks as x402info.com/validator | One unpaid request to the given URL |
| `decode_challenge` | Explains a pasted 402 body or `payment-required` header | None |
| `search_endpoints` | Searches ~51,000 paid APIs (Coinbase x402 Bazaar) plus the x402info registry | None (local copy) |
| `get_endpoint` | Full record for one endpoint: options, prices, schema, usage | None (local copy) |
| `whats_new` | Added / removed / repriced endpoints and monitored outages since a date | x402info API |
| `monitored_endpoints` | x402info registry with uptime | x402info API |
| `ecosystem_stats` | Counts by network, price spread, most used | None (local copy) |

## How it works
- **Bazaar copy** (`src/bazaar.ts`): the Bazaar API only pages, so the whole catalogue is fetched 1,000 at a time
  every 4 hours (`REFRESH_HOURS`), kept in memory in a compact form, and saved to `DATA_DIR/bazaar.json` so a
  restart answers immediately. Each refresh is diffed with the last to log additions, removals and price changes
  (`changes.json`, 60 days). Change tracking starts at the first refresh, so `whats_new` reports that date.
- **Registry** (`src/registry.ts`): x402info's own monitored endpoints and health checks, read through the site's
  public API with the public anon key (`X402INFO_ANON_KEY`). Only named columns are selected; the table also holds
  submitters' email addresses.
- **Validator safety** (`src/safe-fetch.ts`): only http(s) on ports 80, 443, 8080, 8443; every address is checked
  at connect time (no DNS-rebinding gap), including after redirects (max 3); private, loopback, link-local,
  metadata, reserved and the host's own public addresses (`EXTRA_BLOCKED_IPS`) are refused. Response bodies are
  capped at 64 KB. Rate limit: 10 checks a minute and 200 a day per IP, 120 a minute overall. POST is used only
  for endpoints the Bazaar lists as POST, with an empty JSON body, so the tool can't relay arbitrary POSTs.
- **Prices**: converted to dollars only for USDC/USDT (6 decimals) off BNB Chain; anything else is shown as a raw
  atomic amount rather than guessed.

## Develop
```sh
npm install
echo "X402INFO_ANON_KEY=<public anon key from the x402info site build>" > .env.local
npm test                                   # unit tests
(set -a; . ./.env.local; set +a; npm run dev)   # serves http://127.0.0.1:3011/mcp
node test/smoke.mjs http://127.0.0.1:3011/mcp   # end-to-end check of every tool
```

## Deploy (apps-1)
First time: create `/srv/apps/x402info-mcp/{web,data}` and `/srv/apps/x402info-mcp/app.env` with
`X402INFO_ANON_KEY=...`, add the Caddy site (`/srv/caddy/sites/x402info-mcp.caddy`), then `./deploy.sh`.
Memory: about 600 MB resident with the full catalogue (container limit 768 MB, V8 heap 320 MB).
