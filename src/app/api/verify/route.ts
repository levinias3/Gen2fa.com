import { NextRequest, NextResponse } from "next/server";
import { verifyCode } from "@/src/lib/totp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/verify — check a 2FA code against a secret on the server. */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Yêu cầu JSON không hợp lệ." }, { status: 400 });
  }
  const b = body as Record<string, unknown>;
  const delta = verifyCode(
    { secret: String(b.secret || ""), digits: b.digits === 8 ? 8 : 6, period: b.period === 60 ? 60 : 30 },
    String(b.token || ""),
    1
  );
  return NextResponse.json({ valid: delta !== null, delta });
}
