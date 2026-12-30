import { NextRequest, NextResponse } from "next/server";
import { generateQrSvg, normalizeSecret } from "@/src/lib/totp";
import { extractKeyFromInput, resolveAccount } from "@/src/lib/account-lookup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/qr — real scannable otpauth:// QR for the exact key + account. */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Yêu cầu JSON không hợp lệ." }, { status: 400 });
  }
  const b = body as Record<string, unknown>;
  // Accept either a raw Base32 secret or a full otpauth:// URI / "email:KEY" string.
  const embedded = typeof b.secret === "string" ? extractKeyFromInput(b.secret) : null;
  const secret = normalizeSecret(embedded ? embedded.secret : b.secret);
  if (!secret) {
    return NextResponse.json({ error: "Key không hợp lệ. Cần Base32 (A–Z, 2–7), tối thiểu 8 ký tự." }, { status: 400 });
  }
  const explicitAccount = typeof b.account === "string" && b.account.trim() ? b.account.trim() : "";
  const account = explicitAccount || (await resolveAccount(secret)) || (typeof b.issuer === "string" ? b.issuer : "Genkey");
  try {
    const result = await generateQrSvg({
      id: "qr",
      issuer: typeof b.issuer === "string" ? b.issuer.slice(0, 80) : "Genkey",
      account: account.slice(0, 120),
      secret,
      digits: b.digits === 8 ? 8 : 6,
      period: b.period === 60 ? 60 : 30,
    });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Không thể tạo mã QR." }, { status: 500 });
  }
}
