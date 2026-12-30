import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { TOTP, Secret } = require("otpauth");

// RFC 6238 test vectors (SHA-1, 8 digits, T0=0, X=30)
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

function rfcTotp(secret, timestamp, digits = 8) {
  return new TOTP({ secret: Secret.fromBase32(secret), algorithm: "SHA1", digits, period: 30 })
    .generate({ timestamp });
}

test("otpauth engine matches RFC 6238 SHA-1 vectors", () => {
  assert.equal(rfcTotp(RFC_SECRET, 59 * 1000), "94287082");
  assert.equal(rfcTotp(RFC_SECRET, 1111111109 * 1000), "07081804");
  assert.equal(rfcTotp(RFC_SECRET, 1111111111 * 1000), "14050471");
  assert.equal(rfcTotp(RFC_SECRET, 1234567890 * 1000), "89005924");
  assert.equal(rfcTotp(RFC_SECRET, 2000000000 * 1000), "69279037");
  assert.equal(rfcTotp(RFC_SECRET, 20000000000 * 1000), "65353130");
});
