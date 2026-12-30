import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/src/lib/admin/auth";
import { readDb, updateDb, type VisitorEvent } from "@/src/lib/admin/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function localDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseRange(value: string | null): number {
  if (value === "today") return 1;
  if (value === "7days") return 7;
  if (value === "30days") return 30;
  return 90;
}

function summarize(events: VisitorEvent[], days: number, now: Date) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  const startMs = start.getTime();
  const filtered = events.filter(e => new Date(e.time).getTime() >= startMs);

  const daily = new Map<string, { visitors: Set<string>; views: number }>();
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    daily.set(localDay(d), { visitors: new Set(), views: 0 });
  }
  const uniq = new Map<string, Set<string>>();
  const browsers = new Map<string, number>();
  const devices = new Map<string, number>();
  const countries = new Map<string, number>();
  const referrers = new Map<string, number>();
  const paths = new Map<string, number>();

  for (const e of filtered) {
    const day = localDay(new Date(e.time));
    const bucket = daily.get(day);
    if (bucket) {
      bucket.views++;
      bucket.visitors.add(e.ipHash);
    }
    if (!uniq.has(day)) uniq.set(day, new Set());
    uniq.get(day)!.add(e.ipHash);
    browsers.set(e.browser, (browsers.get(e.browser) || 0) + 1);
    devices.set(e.device, (devices.get(e.device) || 0) + 1);
    countries.set(e.country, (countries.get(e.country) || 0) + 1);
    const ref = e.referrer ? new URL(e.referrer).hostname.replace(/^www\./, "") : "Trực tiếp";
    try {
      referrers.set(ref, (referrers.get(ref) || 0) + 1);
    } catch {
      referrers.set("Trực tiếp", (referrers.get("Trực tiếp") || 0) + 1);
    }
    paths.set(e.path, (paths.get(e.path) || 0) + 1);
  }

  const chart = [...daily.entries()].map(([date, b]) => ({ date, visitors: b.visitors.size, views: b.views }));
  const totalViews = filtered.length;
  const totalUnique = new Set(filtered.map(e => e.ipHash)).size;
  const bots = filtered.filter(e => e.isBot).length;
  const top = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, value]) => ({ name, value }));

  return {
    range: days,
    totalViews,
    totalUnique,
    totalReal: totalViews - bots,
    bots,
    chart,
    browsers: top(browsers),
    devices: top(devices),
    countries: top(countries),
    referrers: top(referrers),
    paths: top(paths),
    recent: filtered.slice(-40).reverse().map(e => ({
      id: e.id, time: e.time, path: e.path, referrer: e.referrer,
      country: e.country, browser: e.browser, device: e.device, isBot: e.isBot,
    })),
  };
}

export async function GET(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const days = parseRange(request.nextUrl.searchParams.get("range"));
  return NextResponse.json(summarize((await readDb()).visitorLog, days, new Date()));
}

export async function DELETE() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  await updateDb(db => { db.visitorLog = []; });
  return NextResponse.json({ ok: true });
}

