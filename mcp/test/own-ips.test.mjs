import { test } from "node:test";
import assert from "node:assert/strict";
process.env.EXTRA_BLOCKED_IPS = "178.104.232.190, 2a01:4f8:1c18:542b::/64";
const { isBlockedAddress } = await import("../dist/safe-fetch.js");

test("the host's own public addresses are blocked, neighbours are not", () => {
  assert.equal(isBlockedAddress("178.104.232.190"), true);
  assert.equal(isBlockedAddress("::ffff:178.104.232.190"), true);
  assert.equal(isBlockedAddress("2a01:4f8:1c18:542b::1"), true);
  assert.equal(isBlockedAddress("2a01:4f8:1c18:542b:dead:beef::5"), true);
  assert.equal(isBlockedAddress("178.104.232.191"), false);
  assert.equal(isBlockedAddress("2a01:4f8:1c18:542c::1"), false);
});
