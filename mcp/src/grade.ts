// Grading an x402 challenge. The nine checks and the score are the same as the x402info.com validator
// (supabase/functions/validate-402), so the connector and the website agree.
import { network, price } from "./networks.js";

export interface Check { label: string; pass: boolean; detail: string }

/** Decode a challenge from a JSON body, or from a base64 / JSON payment-required header value. */
export function parseChallenge(body: string, header?: string | null): { challenge: Record<string, any> | null; source: "header" | "body" | null; parsedBody: Record<string, any> | null } {
  let parsedBody: Record<string, any> | null = null;
  try { const v = JSON.parse(body); parsedBody = v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { parsedBody = null; }
  let fromHeader: Record<string, any> | null = null;
  if (header) {
    for (const attempt of [() => JSON.parse(Buffer.from(header, "base64").toString("utf8")), () => JSON.parse(header)]) {
      try { const v = attempt(); if (v && typeof v === "object") { fromHeader = v; break; } } catch { /* next */ }
    }
  }
  if (parsedBody && (parsedBody.accepts || parsedBody.x402Version)) return { challenge: parsedBody, source: "body", parsedBody };
  if (fromHeader) return { challenge: fromHeader, source: "header", parsedBody };
  return { challenge: parsedBody, source: parsedBody ? "body" : null, parsedBody };
}

/** Each payment option in a challenge, in readable form. */
export function paymentOptions(challenge: Record<string, any> | null) {
  const accepts = challenge?.accepts ?? challenge?.paymentRequirements;
  if (!Array.isArray(accepts)) return [];
  return accepts.slice(0, 10).map((a: Record<string, any>) => {
    const net = network(a?.network);
    return {
      scheme: a?.scheme ?? null, network: net.name, network_id: net.id, testnet: net.testnet,
      price: price(a), pay_to: a?.payTo ?? a?.recipient ?? a?.address ?? null,
      resource: a?.resource ?? challenge?.resource?.url ?? null,
      description: typeof a?.description === "string" ? a.description.slice(0, 300) : null,
      max_timeout_seconds: a?.maxTimeoutSeconds ?? null,
    };
  });
}

export function grade(status: number, headers: Record<string, string>, body: string) {
  const { challenge, source, parsedBody } = parseChallenge(body, headers["payment-required"] ?? headers["x-payment-required"]);
  const accepts = challenge?.accepts ?? challenge?.paymentRequirements;
  const first = (Array.isArray(accepts) ? accepts[0] : undefined) as Record<string, any> | undefined;
  const wwwAuth = headers["www-authenticate"] ?? "";
  const amount = first?.maxAmountRequired ?? first?.amount ?? first?.price;
  const checks: Check[] = [
    { label: "Returns HTTP 402 Payment Required", pass: status === 402, detail: `Got HTTP ${status}` },
    { label: "Machine-readable challenge (JSON body or payment-required header)", pass: !!challenge,
      detail: source === "header" ? "Challenge decoded from the payment-required header" : parsedBody ? "Valid JSON payload returned" : "No machine-readable challenge found" },
    { label: "Declares payment requirements (accepts / paymentRequirements)", pass: Array.isArray(accepts) && accepts.length > 0,
      detail: Array.isArray(accepts) ? `${accepts.length} payment option(s) advertised` : "No accepts[] array found" },
    { label: "Specifies a network", pass: !!first?.network, detail: first?.network ? String(first.network) : "network field missing" },
    { label: "Specifies an amount", pass: !!amount, detail: String(amount ?? "amount field missing") },
    { label: "Specifies a pay-to address", pass: !!(first?.payTo ?? first?.recipient ?? first?.address), detail: first?.payTo ? "payTo present" : "payTo / recipient field missing" },
    { label: "x402 version declared", pass: !!(challenge?.x402Version ?? challenge?.version), detail: String(challenge?.x402Version ?? challenge?.version ?? "x402Version missing") },
    { label: "CORS enabled for browser clients", pass: !!headers["access-control-allow-origin"], detail: headers["access-control-allow-origin"] ?? "No Access-Control-Allow-Origin header" },
    { label: "WWW-Authenticate hint (optional, L402-style)", pass: wwwAuth.length > 0, detail: wwwAuth || "Not present (fine for x402)" },
  ];
  const required = checks.slice(0, 7);
  const score = Math.round((required.filter((c) => c.pass).length / required.length) * 100);
  const verdict = score === 100 ? "Fully x402-compliant" : score >= 70 ? "Mostly compliant — minor gaps" : score >= 30 ? "Partially compliant" : "Not an x402 endpoint";
  const options = paymentOptions(challenge);
  const notes: string[] = [];
  if (status === 405) notes.push("The endpoint rejected GET (HTTP 405). It may only accept POST; this check sends a single unpaid GET.");
  if (status === 401 || status === 403) notes.push("The endpoint asked for authentication instead of payment.");
  if (options.some((o) => o.testnet)) notes.push("At least one payment option is on a test network (no real money).");
  if (challenge?.error) notes.push(`The challenge includes an error message: ${String(challenge.error).slice(0, 200)}`);
  return { score, verdict, checks, x402_version: challenge?.x402Version ?? challenge?.version ?? null, challenge_source: source, payment_options: options, notes };
}
