import { readDb } from "./admin/store";

/** Resolve the Gmail/account tied to a Base32 key from the CMS key → account map. */
export async function resolveAccount(secret: string): Promise<string> {
  try {
    const db = await readDb();
    const mapped = db.accountMap?.[secret.replace(/[\s=]+/g, "").toUpperCase()];
    return mapped || "";
  } catch {
    return "";
  }
}

/** Extract an otpauth:// URI or "email:KEY" pasted into the key box (account lives in CMS map). */
export function extractKeyFromInput(input: string): { secret: string } | null {
  const raw = input.trim();
  if (!raw) return null;
  if (/^otpauth:\/\//i.test(raw)) {
    try {
      const param = new URL(raw).searchParams.get("secret") || "";
      const secret = param.replace(/[\s=]+/g, "").toUpperCase();
      return /^[A-Z2-7]{6,}$/.test(secret) ? { secret } : null;
    } catch {
      return null;
    }
  }
  const withAccount = raw.match(/^([^\s:]+@[^\s:]+)\s*[: ]\s*([A-Za-z2-7=\s]+)$/);
  if (withAccount) {
    const secret = withAccount[2].replace(/[\s=]+/g, "").toUpperCase();
    if (/^[A-Z2-7]{6,}$/.test(secret)) return { secret };
  }
  return null;
}
