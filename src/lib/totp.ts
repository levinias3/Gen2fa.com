import { TOTP, Secret, URI } from "otpauth";
import QRCode from "qrcode";

export interface KeyInput {
  id: string;
  issuer: string;
  account: string;
  secret: string;
  digits?: number;
  period?: number;
}

export interface GeneratedCode {
  id: string;
  issuer: string;
  account: string;
  code: string;
  formattedCode: string;
  digits: number;
  period: number;
  remaining: number;
  expiresAt: number;
  otpauthUri: string;
}

const BASE32_RE = /^[A-Z2-7]+=*$/;

export function normalizeSecret(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const clean = input.replace(/\s+/g, "").toUpperCase();
  if (!BASE32_RE.test(clean)) return null;
  const unpadded = clean.replace(/=+$/, "");
  // Minimum 6 Base32 chars = 3 bytes = 24 bits, enough for HMAC-SHA1.
  if (unpadded.length < 6) return null;
  // Preserve the user's exact key (minus whitespace and trailing padding).
  return unpadded;
}

export function formatCode(raw: string): string {
  const half = Math.ceil(raw.length / 2);
  return raw.slice(0, half) + " " + raw.slice(half);
}

/** Build a TOTP instance from an already-normalized Base32 secret. */
function makeTotp(issuer: string, account: string, secret: string, digits: number, period: number): TOTP {
  // otpauth's Secret derives random bytes when given a base32 string, so we
  // supply the decoded bytes directly and keep the exact original Base32 in
  // the generated otpauth:// URI.
  const buffer = Secret.fromBase32(secret).buffer;
  const normalizedSecret = new Secret({ buffer });
  Object.defineProperty(normalizedSecret, "base32", {
    get: () => secret,
    enumerable: true,
  });
  return new TOTP({
    issuer: issuer || "Genkey",
    label: account || "Genkey",
    algorithm: "SHA1",
    digits,
    period,
    secret: normalizedSecret,
  });
}

export function buildOtpauthUri(key: KeyInput, secret: string): string {
  return makeTotp(key.issuer, key.account, secret, key.digits === 8 ? 8 : 6, key.period === 60 ? 60 : 30).toString();
}

/** Generate one live RFC 6238 TOTP code for a key, tied to server time. */
export function generateCode(key: KeyInput, now = Date.now()): GeneratedCode {
  const secret = normalizeSecret(key.secret);
  if (!secret) throw new Error("INVALID_SECRET");
  const digits = key.digits === 8 ? 8 : 6;
  const period = key.period === 60 ? 60 : 30;
  const totp = makeTotp(key.issuer, key.account, secret, digits, period);
  const code = totp.generate({ timestamp: now });
  const elapsed = Math.floor(now / 1000) % period;
  return {
    id: key.id,
    issuer: key.issuer || "Genkey",
    account: key.account || "Genkey",
    code,
    formattedCode: formatCode(code),
    digits,
    period,
    remaining: period - elapsed,
    expiresAt: (Math.floor(now / 1000 / period) + 1) * period * 1000,
    otpauthUri: totp.toString(),
  };
}

/** Generate all codes for the current batch of keys. */
export function generateCodes(keys: KeyInput[], now = Date.now()): GeneratedCode[] {
  return keys.map(k => generateCode(k, now));
}

/** Verify a user-submitted code, allowing ±1 time step for clock drift. */
export function verifyCode(key: Pick<KeyInput, "secret" | "digits" | "period">, token: string, window = 1, now = Date.now()): number | null {
  const secret = normalizeSecret(key.secret);
  if (!secret || typeof token !== "string") return null;
  const cleanToken = token.replace(/\s+/g, "");
  if (!/^\d{6,8}$/.test(cleanToken)) return null;
  const totp = makeTotp("Genkey", "Verify", secret, key.digits === 8 ? 8 : 6, key.period === 60 ? 60 : 30);
  return totp.validate({ token: cleanToken, window, timestamp: now });
}

/** Create a real scannable SVG QR encoding the exact otpauth:// URI of this key. */
export async function generateQrSvg(key: KeyInput): Promise<{ uri: string; svg: string }> {
  const secret = normalizeSecret(key.secret);
  if (!secret) throw new Error("INVALID_SECRET");
  const uri = buildOtpauthUri(key, secret);
  const svg = await QRCode.toString(uri, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 2,
    width: 220,
    color: { dark: "#182538", light: "#ffffff" },
  });
  return { uri, svg };
}

/** Parse an otpauth:// URI back into a key (for future QR import). */
export function parseOtpauthUri(uri: string) {
  const parsed = URI.parse(uri);
  const totp = parsed instanceof TOTP ? parsed : null;
  return {
    issuer: totp?.issuer || "Genkey",
    account: totp?.label || "Genkey",
    secret: parsed.secret.base32,
    digits: totp?.digits,
    period: totp?.period,
  };
}
