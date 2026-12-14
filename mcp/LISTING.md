# Directory listing draft (not submitted)

Submit only after mcp.x402info.com resolves and the site's /connect, /privacy and /terms pages are deployed.

- **Name:** x402info
- **Server URL:** https://mcp.x402info.com/mcp · Streamable HTTP · **Authentication:** none (public data only)
- **Short description:** Validate x402 payment endpoints and search about 50,000 paid APIs for AI agents.
- **Long description:** x402 lets APIs charge per request with HTTP 402 and stablecoin payments. This connector
  grades any endpoint's 402 payment challenge, explains pasted challenges, searches the Coinbase x402 Bazaar and the
  x402info registry by topic, network and price (with real 30-day usage), and reports new endpoints, price changes
  and outages since a date. It is read-only and never makes a payment.
- **Categories:** Developer tools; Financial services
- **Docs:** https://x402info.com/connect · **Privacy:** https://x402info.com/privacy · **Terms:** https://x402info.com/terms
  · **Support:** privacy@x402info.com (or a support address you prefer)
- **Reads/writes:** read only. `validate_endpoint` sends one unpaid request to the URL the user gives
  (openWorldHint: true); every other tool reads x402info's own copy of public data.
- **Test account:** not applicable (no login).

## Tools
validate_endpoint, decode_challenge, search_endpoints, get_endpoint, whats_new, monitored_endpoints, ecosystem_stats.
All have titles and readOnlyHint: true, destructiveHint: false.

## Example prompts and expected results
1. "Find x402 weather APIs on Base under one cent a call." → search_endpoints; a list of weather endpoints at about
   $0.002 with URLs and 30-day usage.
2. "Is https://console.ax1.vc/api/dashboard/q-verdict/resource a valid x402 endpoint, and what does it charge?"
   → validate_endpoint; score 100, "Fully x402-compliant", $0.02 USDC on Base.
3. "Decode this payment-required header: <base64>." → decode_challenge; network, price, asset and pay-to address.
4. "What changed in the x402 ecosystem this week?" → whats_new; counts and lists of added, removed and repriced
   endpoints, plus outages among monitored endpoints.
5. "How big is the x402 ecosystem and which networks does it use?" → ecosystem_stats; about 51,000 resources,
   mostly Base, then Solana, Polygon and Arbitrum; median price about half a cent.

## MCP Registry (after DNS)
Add a server.json like site-mcp's with name `com.x402info/x402info` and remote
`https://mcp.x402info.com/mcp`; publishing needs domain auth for x402info.com (an HTTP well-known file or DNS TXT).
