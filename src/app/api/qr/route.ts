import { NextRequest, NextResponse } from "next/server";
import { generateQrSvg, normalizeSecret } from "@/src/lib/totp";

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
  const secret = normalizeSecret(b.secret);
  if (!secret) {
    return NextResponse.json({ error: "Key không hợp lệ. Cần Base32 (A–Z, 2–7), tối thiểu 8 ký tự." }, { status: 400 });
  }
  try {
    const result = await generateQrSvg({
      id: "qr",
      issuer: typeof b.issuer === "string" ? b.issuer.slice(0, 80) : "Genkey",
      account: typeof b.account === "string" ? b.account.slice(0, 120) : "Genkey",
      secret,
      digits: b.digits === 8 ? 8 : 6,
      period: b.period === 60 ? 60 : 30,
    });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Không thể tạo mã QR." }, { status: 500 });
  }
}
