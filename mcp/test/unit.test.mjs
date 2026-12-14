import { test } from "node:test";
import assert from "node:assert/strict";
import { isBlockedAddress, checkUrl, safeGet, FetchRefused } from "../dist/safe-fetch.js";
import { grade, parseChallenge } from "../dist/grade.js";
import { price, network, networkMatches } from "../dist/networks.js";

test("blocks private, loopback, link-local, metadata and reserved addresses", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.17.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
    "224.0.0.1", "255.255.255.255", "::1", "::", "fe80::1", "fd00::1", "fc00::abcd", "::ffff:127.0.0.1", "::ffff:7f00:1",
    "::ffff:169.254.169.254", "64:ff9b::a9fe:a9fe", "2002:7f00:1::", "ff02::1", "2001:db8::1", "not-an-ip"])
    assert.equal(isBlockedAddress(ip), true, ip);
});

test("allows public addresses", () => {
  for (const ip of ["8.8.8.8", "1.1.1.1", "178.104.232.190", "2606:4700:4700::1111", "::ffff:8.8.8.8"])
    assert.equal(isBlockedAddress(ip), false, ip);
});

test("rejects bad URLs before any request", () => {
  for (const u of ["ftp://example.com", "http://user:pw@example.com", "http://example.com:22/", "http://127.0.0.1/",
    "http://[::1]/", "http://169.254.169.254/latest/meta-data", "http://localhost:8002/", "http://foo.internal/", "nonsense"])
    assert.throws(() => checkUrl(u), FetchRefused, u);
  assert.equal(checkUrl("https://example.com:8443/x").port, "8443");
});

test("a hostname that resolves to loopback is refused at connect time", async () => {
  await assert.rejects(() => safeGet("http://localtest.me/"), (e) => e instanceof FetchRefused || /non-public/.test(String(e)));
});

test("a redirect to an internal address is refused", async () => {
  // A local server can't be reached directly (loopback is blocked), so test the redirect check via checkUrl,
  // which safeGet applies to every Location header.
  assert.throws(() => checkUrl(new URL("http://10.0.0.5/admin", "https://example.com/").toString()), FetchRefused);
});

const challenge = {
  x402Version: 2, error: "payment required",
  accepts: [{ scheme: "exact", network: "eip155:8453", amount: "10000", asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    payTo: "0xabc", maxTimeoutSeconds: 60, extra: { name: "USD Coin", version: "2" } },
  { scheme: "exact", network: "eip155:84532", amount: "10000", asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", payTo: "0xabc", extra: { name: "USDC" } }],
};

test("grades a full challenge 100 and reads prices", () => {
  const g = grade(402, { "access-control-allow-origin": "*" }, JSON.stringify(challenge));
  assert.equal(g.score, 100);
  assert.equal(g.payment_options[0].price.display, "$0.01");
  assert.equal(g.payment_options[0].network, "Base");
  assert.equal(g.payment_options[1].testnet, true);
  assert.ok(g.notes.some((n) => /test network/.test(n)));
});

test("reads a base64 payment-required header", () => {
  const h = Buffer.from(JSON.stringify(challenge)).toString("base64");
  const g = grade(402, { "payment-required": h }, "");
  assert.equal(g.challenge_source, "header");
  assert.equal(g.score, 100);
  assert.equal(parseChallenge("", h).challenge.x402Version, 2);
});

test("a plain 200 page scores low", () => {
  const g = grade(200, {}, "<html>hi</html>");
  assert.equal(g.score, 0);
  assert.equal(g.verdict, "Not an x402 endpoint");
});

test("prices: USDC to dollars, BNB Chain and unknown assets stay raw", () => {
  assert.equal(price({ network: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp", amount: "1000", asset: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" }).usd, 0.001);
  assert.equal(price({ network: "eip155:56", amount: "1000000000000000000", extra: { name: "USD Coin" } }).usd, null);
  assert.equal(price({ network: "base", maxAmountRequired: "2500000", extra: { name: "USD Coin" } }).display, "$2.50");
  assert.match(price({ network: "base", amount: "5", extra: { name: "Mystery" } }).display, /atomic units of Mystery/);
});

test("network names and matching", () => {
  assert.equal(network("eip155:8453").name, "Base");
  assert.equal(network("eip155:99999-sepolia").testnet, true);
  assert.ok(networkMatches("eip155:8453", "base"));
  assert.ok(!networkMatches("eip155:84532", "base"));
  assert.ok(networkMatches("eip155:84532", "base-sepolia"));
  assert.ok(networkMatches("solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp", "Solana"));
});
