// An unpaid GET to a public URL, with SSRF protection.
// The server runs next to internal services, so every connection (including after redirects) must go to a
// public address on an allowed port. The check runs inside DNS lookup, so the address that is checked is the
// address that is connected to (no DNS-rebinding gap). IP-literal hosts skip DNS and are checked directly.
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request as httpRequest, type IncomingHttpHeaders } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";

const ALLOWED_PORTS = new Set([80, 443, 8080, 8443]);
// The host's own public addresses (or ranges, as CIDR), e.g. "178.104.232.190,2a01:4f8:1c18:542b::/64".
// Reaching the host through its public address from inside would bypass the firewall.
const EXTRA_BLOCKED = (process.env.EXTRA_BLOCKED_IPS ?? "").split(",").map((s) => s.trim()).filter(Boolean)
  .map((s) => { const [ip, bits] = s.split("/"); return { ip, bits: bits === undefined ? (isIP(ip) === 6 ? 128 : 32) : Number(bits) }; });
const MAX_BYTES = 64 * 1024;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;
export const USER_AGENT = "x402info-validator/1.0 (+https://x402info.com/validator)";

const v4 = (ip: string) => ip.split(".").map(Number);
const inV4 = (ip: string, base: string, bits: number) => {
  const a = v4(ip), b = v4(base);
  const n = (x: number[]) => ((x[0] << 24) >>> 0) + (x[1] << 16) + (x[2] << 8) + x[3];
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return ((n(a) & mask) >>> 0) === ((n(b) & mask) >>> 0);
};
const BLOCKED_V4: [string, number][] = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];

/** IPv6 text to eight 16-bit words, or null if malformed. Handles :: and a trailing dotted IPv4 part. */
function expandV6(ip: string): number[] | null {
  let s = ip.toLowerCase().split("%")[0];
  const m = s.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (m) {
    const p = v4(m[2]);
    if (p.some((x) => !(x >= 0 && x <= 255))) return null;
    s = `${m[1]}${((p[0] << 8) | p[1]).toString(16)}:${((p[2] << 8) | p[3]).toString(16)}`;
  }
  const parts = s.split("::");
  if (parts.length > 2) return null;
  const head = parts[0] ? parts[0].split(":") : [];
  const tail = parts.length === 2 && parts[1] ? parts[1].split(":") : [];
  const fill = 8 - head.length - tail.length;
  if (parts.length === 1 ? fill !== 0 : fill < 1) return null;
  const out = [...head, ...Array(parts.length === 2 ? fill : 0).fill("0"), ...tail]
    .map((x) => (/^[0-9a-f]{1,4}$/.test(x) ? parseInt(x, 16) : NaN));
  return out.length === 8 && out.every(Number.isFinite) ? out : null;
}

function inRange(ip: string, base: string, bits: number): boolean {
  const fam = isIP(ip);
  if (fam !== isIP(base)) return false;
  if (fam === 4) return inV4(ip, base, bits);
  const a = expandV6(ip), b = expandV6(base);
  if (!a || !b) return false;
  for (let i = 0; i < 8 && bits > 0; i++, bits -= 16) {
    const mask = bits >= 16 ? 0xffff : (0xffff << (16 - bits)) & 0xffff;
    if ((a[i] & mask) !== (b[i] & mask)) return false;
  }
  return true;
}

/** True when an address must not be contacted (private, loopback, link-local, reserved, multicast, or listed). */
export function isBlockedAddress(ip: string): boolean {
  if (EXTRA_BLOCKED.some((b) => inRange(ip, b.ip, b.bits))) return true;
  const fam = isIP(ip);
  if (fam === 4) return BLOCKED_V4.some(([b, bits]) => inV4(ip, b, bits));
  if (fam !== 6) return true;
  const w = expandV6(ip);
  if (!w) return true;
  if (w.every((x) => x === 0)) return true;                                   // ::
  if (w.slice(0, 7).every((x) => x === 0) && w[7] === 1) return true;          // ::1
  const embedded = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  if (w.slice(0, 5).every((x) => x === 0) && w[5] === 0xffff) return isBlockedAddress(embedded(w[6], w[7]));  // ::ffff:a.b.c.d
  if (w.slice(0, 6).every((x) => x === 0)) return true;                        // ::a.b.c.d (deprecated)
  if (w[0] === 0x64 && w[1] === 0xff9b) return isBlockedAddress(embedded(w[6], w[7]));                       // NAT64
  if ((w[0] & 0xfe00) === 0xfc00) return true;                                 // fc00::/7 unique local
  if ((w[0] & 0xffc0) === 0xfe80) return true;                                 // fe80::/10 link local
  if ((w[0] & 0xff00) === 0xff00) return true;                                 // multicast
  if (w[0] === 0x2001 && w[1] === 0x0db8) return true;                         // documentation
  if (w[0] === 0x2002) return isBlockedAddress(embedded(w[1], w[2]));          // 6to4
  return false;
}

export class FetchRefused extends Error {}

function guardedLookup(hostname: string, options: { all?: boolean; family?: number }, cb: (...a: any[]) => void) {
  dnsLookup(hostname, { all: true, family: options.family ?? 0 }, (err, addrs: LookupAddress[]) => {
    if (err) return cb(err);
    if (!addrs.length) return cb(new FetchRefused(`${hostname} has no address`));
    const bad = addrs.find((a) => isBlockedAddress(a.address));
    if (bad) return cb(new FetchRefused(`${hostname} resolves to a non-public address; only public internet hosts can be checked`));
    if (options.all) return cb(null, addrs);
    cb(null, addrs[0].address, addrs[0].family);
  });
}

/** Throws FetchRefused if the URL itself is not acceptable (scheme, port, credentials, literal private IP). */
export function checkUrl(raw: string): URL {
  let u: URL;
  try { u = new URL(raw); } catch { throw new FetchRefused("Not a valid URL"); }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new FetchRefused("Only http and https URLs can be checked");
  if (u.username || u.password) throw new FetchRefused("URLs with credentials are not accepted");
  const port = u.port ? Number(u.port) : u.protocol === "https:" ? 443 : 80;
  if (!ALLOWED_PORTS.has(port)) throw new FetchRefused(`Port ${port} is not allowed; use 80, 443, 8080 or 8443`);
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && isBlockedAddress(host)) throw new FetchRefused("That address is not on the public internet");
  if (/^(localhost|.*\.localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i.test(host)) throw new FetchRefused("That host is not on the public internet");
  return u;
}

export interface FetchResult { url: string; status: number; headers: Record<string, string>; body: string; truncated: boolean; latency_ms: number; redirects: string[] }

function once(u: URL, method: "GET" | "POST"): Promise<{ status: number; headers: IncomingHttpHeaders; body: string; truncated: boolean }> {
  return new Promise((resolve, reject) => {
    const req = (u.protocol === "https:" ? httpsRequest : httpRequest)(u, {
      method, lookup: guardedLookup as any, timeout: TIMEOUT_MS,
      headers: { "User-Agent": USER_AGENT, Accept: "application/json, */*", ...(method === "POST" ? { "Content-Type": "application/json", "Content-Length": "2" } : {}) },
    }, (res) => {
      const chunks: Buffer[] = []; let size = 0; let truncated = false;
      res.on("data", (c: Buffer) => {
        if (size >= MAX_BYTES) { truncated = true; res.destroy(); return; }
        chunks.push(c.subarray(0, MAX_BYTES - size)); size += c.length; if (size > MAX_BYTES) truncated = true;
      });
      const done = () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8"), truncated });
      res.on("end", done); res.on("close", done); res.on("error", done);
    });
    req.on("timeout", () => req.destroy(new FetchRefused(`No response within ${TIMEOUT_MS / 1000} seconds`)));
    req.on("error", reject);
    req.end(method === "POST" ? "{}" : undefined);
  });
}

/** One unpaid request (GET, or an empty-JSON POST), following up to three redirects, each checked again.
 *  Never sends a payment header. Redirects are followed with GET. */
export async function safeGet(raw: string, method: "GET" | "POST" = "GET"): Promise<FetchResult> {
  let u = checkUrl(raw);
  const redirects: string[] = [];
  const started = Date.now();
  for (;;) {
    const r = await once(u, redirects.length ? "GET" : method);
    const loc = r.headers.location;
    if (r.status >= 300 && r.status < 400 && loc && redirects.length < MAX_REDIRECTS) {
      redirects.push(u.toString());
      u = checkUrl(new URL(String(loc), u).toString());
      continue;
    }
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(r.headers)) if (v !== undefined) headers[k] = (Array.isArray(v) ? v.join(", ") : String(v)).slice(0, /payment-required/.test(k) ? 32_000 : 2000);
    return { url: u.toString(), status: r.status, headers, body: r.body, truncated: r.truncated, latency_ms: Date.now() - started, redirects };
  }
}
