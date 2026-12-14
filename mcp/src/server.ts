// x402info MCP server: public, read-only, no login (Streamable HTTP, stateless).
// Validates x402 endpoints and searches the x402 ecosystem. Never makes a payment.
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import * as bazaar from "./bazaar.js";
import { count, flush } from "./stats.js";
import { registerTools } from "./tools.js";

const PORT = Number(process.env.PORT ?? 3011);
const HOST = process.env.HOST ?? "127.0.0.1";
const SERVER_NAME = process.env.SERVER_NAME ?? "com.x402info/x402info";
const MCP_URL = process.env.MCP_URL ?? "https://mcp.x402info.com/mcp";
const REFRESH_HOURS = Number(process.env.REFRESH_HOURS ?? 4);
const VERSION: string = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

const instructions = "x402info: tools for the x402 payment protocol (HTTP 402 payments for APIs and AI agents). validate_endpoint grades a live endpoint's payment challenge with one unpaid request; decode_challenge explains a challenge offline; search_endpoints and get_endpoint search about 50,000 paid APIs in the Coinbase x402 Bazaar and the x402info registry; whats_new lists additions, removals, price changes and outages since a date; monitored_endpoints and ecosystem_stats give uptime and market figures. Nothing here makes a payment.";

function buildServer(clientIp: string): McpServer {
  const server = new McpServer({ name: SERVER_NAME, title: "x402info", version: VERSION, websiteUrl: "https://x402info.com" }, { instructions });
  registerTools(server, clientIp);
  return server;
}

const clientIp = (req: IncomingMessage) =>
  String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() || req.socket.remoteAddress || "unknown";

function readBody(req: IncomingMessage, limit = 64 * 1024): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => { size += c.length; if (size > limit) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : undefined); } catch (e) { reject(e); } });
    req.on("error", reject);
  });
}

function cors(res: ServerResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID");
  res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id, Mcp-Protocol-Version");
}

const jsonRpcError = (res: ServerResponse, status: number, message: string) =>
  res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message }, id: null }));

const home = () => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>x402info · MCP server</title><body style="font:16px/1.6 system-ui,sans-serif;max-width:42rem;margin:4rem auto;padding:0 1rem">
<h1>x402info · MCP server</h1><p>A public, read-only <a href="https://modelcontextprotocol.io">Model Context Protocol</a> server for the x402 payment protocol, from <a href="https://x402info.com">x402info.com</a>. It validates x402 endpoints with one unpaid request, explains payment challenges, and searches about ${Math.round(bazaar.status().resources / 1000) || 50},000 paid APIs. It never makes a payment.</p>
<p>Server URL: <code>${MCP_URL}</code> (Streamable HTTP, no authentication)</p>
<p><a href="https://x402info.com/connect">How to connect</a> · <a href="https://x402info.com/privacy">Privacy</a> · <a href="https://x402info.com/terms">Terms</a></p></body></html>`;

const http = createServer(async (req, res) => {
  const path = (req.url ?? "/").split("?")[0];
  cors(res);
  if (req.method === "OPTIONS") return void res.writeHead(204).end();
  if (path === "/.well-known/openai-apps-challenge" && process.env.OPENAI_APPS_CHALLENGE)
    return void res.writeHead(200, { "Content-Type": "text/plain" }).end(process.env.OPENAI_APPS_CHALLENGE);
  if (path === "/healthz") {
    const st = bazaar.status();
    return void res.writeHead(st.resources ? 200 : 503, { "Content-Type": "application/json" }).end(JSON.stringify({ ok: !!st.resources, ...st }));
  }
  if (path === "/" && req.method === "GET") return void res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(home());
  if (path !== "/mcp") return void res.writeHead(404, { "Content-Type": "text/plain" }).end("not found");
  if (req.method !== "POST") { res.setHeader("Allow", "POST, OPTIONS"); return jsonRpcError(res, 405, "Method not allowed: this server is stateless; use POST."); }

  let body: unknown;
  try { body = await readBody(req); } catch { return jsonRpcError(res, 400, "Invalid or oversized JSON body."); }
  const server = buildServer(clientIp(req));
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => { void transport.close(); void server.close(); });
  try {
    if ((body as { method?: string })?.method === "initialize") count("initialize");
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  } catch (err) {
    console.error("request failed:", (err as Error).message);
    if (!res.headersSent) jsonRpcError(res, 500, "Internal server error.");
  }
});

bazaar.load();
const refreshNow = () => bazaar.refresh().then(() => console.log(`bazaar: ${bazaar.status().resources} resources (${bazaar.status().last_error ?? "ok"})`));
void refreshNow();
setInterval(() => void refreshNow(), REFRESH_HOURS * 3600_000).unref();

http.listen(PORT, HOST, () => console.log(`${SERVER_NAME} ${VERSION} listening on ${HOST}:${PORT} · ${bazaar.status().resources} resources loaded from snapshot`));
for (const sig of ["SIGTERM", "SIGINT"] as const) process.on(sig, () => { flush(); http.close(); process.exit(0); });
