// Probes a deployed server's validator with internal-address tricks: node test/ssrf-live.mjs [url]
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
const c = new Client({ name: "ssrf", version: "1" });
await c.connect(new StreamableHTTPClientTransport(new URL(process.argv[2] ?? "https://x402info-mcp.178-104-232-190.sslip.io/mcp")));
for (const u of ["http://178.104.232.190/", "https://x402info.com.178-104-232-190.sslip.io/", "http://[2a01:4f8:1c18:542b::1]/", "http://172.17.0.1/",
  "http://2852202686/", "http://0x7f000001/", "http://127.1/", "http://10.0.0.1.nip.io/"]) {
  const r = await c.callTool({ name: "validate_endpoint", arguments: { url: u } });
  console.log("refused?", u.padEnd(50), !!r.isError, (r.structuredContent.error ?? r.structuredContent.verdict ?? "").slice(0, 80));
}
await c.close();
