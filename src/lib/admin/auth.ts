import crypto from "node:crypto";
import { cookies } from "next/headers";
import { readDb, verifyPassword } from "./store";

const SECRET = "IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP";
const COOKIE = `genkey.${SECRET}.session`;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type SessionPayload = { username: string; exp: number; sig: string };

function secret() {
  return process.env.ADMIN_SESSION_SECRET || `${SECRET}-genkey-session-signing-key`;
}

function sign(data: string) {
  return crypto.createHmac("sha256", secret()).update(data).digest("hex");
}

export function createSessionToken(username: string): string {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload = `${username}.${exp}`;
  const sig = sign(payload);
  return Buffer.from(JSON.stringify({ username, exp, sig } satisfies SessionPayload)).toString("base64url");
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  try {
    const parsed = JSON.parse(Buffer.from(token, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.username || !parsed.exp || parsed.exp < Date.now()) return false;
    return sign(`${parsed.username}.${parsed.exp}`) === parsed.sig;
  } catch {
    return false;
  }
}

export async function isAdmin() {
  const jar = await cookies();
  return verifySessionToken(jar.get(COOKIE)?.value);
}

export async function authenticate(username: string, password: string): Promise<boolean> {
  const admin = (await readDb()).admin;
  return username === admin.username && verifyPassword(password, admin.passwordHash);
}

export const ADMIN_COOKIE = COOKIE;
export const ADMIN_SESSION_TTL_MS = SESSION_TTL_MS;
