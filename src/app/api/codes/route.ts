import { NextRequest, NextResponse } from "next/server";
import { generateCodes, generateCode, normalizeSecret, type KeyInput } from "@/src/lib/totp";
import { resolveAccount } from "@/src/lib/account-lookup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseKeys(raw: unknown): KeyInput[] | null {
  if (!Array.isArray(raw) || raw.length > 50) return null;
  const result: KeyInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const k = item as Record<string, unknown>;
    const secret = normalizeSecret(k.secret);
    if (!secret) return null;
    result.push({
      id: typeof k.id === "string" && k.id.length <= 80 ? k.id : "key-" + result.length,
      issuer: typeof k.issuer === "string" ? k.issuer.slice(0, 80) : "Genkey",
      account: typeof k.account === "string" ? k.account.slice(0, 120) : "Genkey",
      secret,
      digits: k.digits === 8 ? 8 : 6,
      period: k.period === 60 ? 60 : 30,
    });
  }
  return result;
}

/** POST /api/codes — generate real TOTP codes from submitted keys. */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Yêu cầu JSON không hợp lệ." }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;
  const now = Date.now();

  if (payload.secret !== undefined) {
    const secret = normalizeSecret(payload.secret);
    if (!secret) {
      return NextResponse.json({ error: "Key không hợp lệ. Cần Base32 (A–Z, 2–7), tối thiểu 8 ký tự." }, { status: 400 });
    }
    try {
      const code = generateCode({
        id: "custom",
        issuer: typeof payload.issuer === "string" ? payload.issuer.slice(0, 80) : "Mã nhập tay",
        account: typeof payload.account === "string" && payload.account.trim()
          ? payload.account.slice(0, 120)
          : (await resolveAccount(secret)) || "Chỉ trên thiết bị này",
        secret,
        digits: payload.digits === 8 ? 8 : 6,
        period: payload.period === 60 ? 60 : 30,
      }, now);
      return NextResponse.json({ serverTime: now, code });
    } catch {
      return NextResponse.json({ error: "Không thể sinh mã từ Key này." }, { status: 400 });
    }
  }

  const keys = parseKeys(payload.keys);
  if (!keys) {
    return NextResponse.json({ error: "Danh sách Key không hợp lệ." }, { status: 400 });
  }

  return NextResponse.json({ serverTime: now, codes: generateCodes(keys, now) });
}

/** GET /api/codes?secret=... — quick health/manual check. */
export async function GET(request: NextRequest) {
  const secret = normalizeSecret(request.nextUrl.searchParams.get("secret"));
  if (!secret) {
    return NextResponse.json({ error: "Thiếu tham số secret (Base32)." }, { status: 400 });
  }
  const now = Date.now();
  const account = (await resolveAccount(secret)) || "Chỉ trên thiết bị này";
  const code = generateCode({ id: "custom", issuer: "Mã nhập tay", account, secret }, now);
  return NextResponse.json({ serverTime: now, code });
}
