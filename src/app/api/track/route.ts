import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { appendVisit, readDb, type VisitorEvent } from "@/src/lib/admin/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BOT_RE = /bot|crawler|spider|slurp|lighthouse|headless|curl|wget|preview|googlebot|bingbot/i;

function parseBrowser(ua: string): string {
  if (/Edg\//i.test(ua)) return "Edge";
  if (/Chrome\//i.test(ua)) return "Chrome";
  if (/Firefox\//i.test(ua)) return "Firefox";
  if (/Safari\//i.test(ua)) return "Safari";
  return "Khác";
}

function parseDevice(ua: string): VisitorEvent["device"] {
  if (/iPad|Tablet|PlayBook/i.test(ua)) return "Tablet";
  if (/Mobile|Android|iPhone|iPod/i.test(ua)) return "Mobile";
  return "Desktop";
}

function parseCountry(req: NextRequest): string {
  const header = req.headers.get("x-vercel-ip-country") || req.headers.get("cf-ipcountry") || req.headers.get("x-country-code");
  if (header && /^[A-Za-z]{2}$/.test(header)) return header.toUpperCase();
  return "VN";
}

export async function POST(request: NextRequest) {
  let body: { path?: string; referrer?: string } = {};
  try { body = await request.json(); } catch {}
  const ua = request.headers.get("user-agent") || "";
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip") || "local";
  const ipHash = crypto.createHash("sha256").update(`${ip}:${ua.slice(0, 120)}`).digest("hex").slice(0, 16);
  const pathname = typeof body.path === "string" ? body.path.slice(0, 200) : "/";
  const referrer = typeof body.referrer === "string" ? body.referrer.slice(0, 500) : "";
  const event: VisitorEvent = {
    id: crypto.randomUUID(),
    time: new Date().toISOString(),
    path: pathname,
    referrer,
    country: parseCountry(request),
    browser: parseBrowser(ua),
    device: parseDevice(ua),
    ipHash,
    isBot: BOT_RE.test(ua),
  };
  await appendVisit(event);
  return NextResponse.json({ ok: true, id: event.id });
}

export async function GET() {
  const events = (await readDb()).visitorLog;
  const last30 = events.slice(-30).reverse();
  return NextResponse.json({ recent: last30 });
}
