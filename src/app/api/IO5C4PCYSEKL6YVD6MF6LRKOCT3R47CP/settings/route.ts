import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/src/lib/admin/auth";
import { hashPassword, readDb, updateDb, type SeoSettings, type Settings } from "@/src/lib/admin/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function str(v: unknown, max = 1000): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function cleanAssetUrl(v: unknown, max = 500): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) return "";
  // Allow uploaded local files, inline SVG/data images, or https image URLs.
  if (/^\/(api\/uploads|uploads)\/logo-[a-f0-9]{16}\.(png|jpg|webp|gif|svg|ico)$/.test(s)) return s;
  if (s.startsWith("data:image/") || /^https?:\/\//i.test(s) || /^<svg[\s>]/i.test(s)) return s.slice(0, max);
  return "";
}

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const { admin, visitorLog: _log, ...settings } = await readDb();
  void _log;
  return NextResponse.json({ settings, username: admin.username });
}

export async function PUT(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }
  const siteName = str(body.siteName, 80) || "Genkey";
  const qrIssuer = str(body.qrIssuer, 80) || "Gen2fa.com";
  const logoText = str(body.logoText, 80) || siteName;
  const logoSvg = cleanAssetUrl(body.logoSvg, 120000);
  const faviconUrl = cleanAssetUrl(body.faviconUrl, 500);
  const primaryColor = /^#[0-9a-fA-F]{6}$/.test(str(body.primaryColor, 7)) ? str(body.primaryColor, 7) : "#2e7cf6";
  const accountMap: Record<string, string> = {};
  const rawMap = body.accountMap && typeof body.accountMap === "object" ? body.accountMap as Record<string, unknown> : {};
  for (const [k, v] of Object.entries(rawMap)) {
    const key = k.replace(/[\s=]+/g, "").toUpperCase();
    const val = typeof v === "string" ? v.trim().slice(0, 120) : "";
    if (/^[A-Z2-7]{6,128}$/.test(key) && val) accountMap[key] = val;
  }
  const seoInput = (body.seo && typeof body.seo === "object" ? body.seo : {}) as Record<string, unknown>;
  const seo: SeoSettings = {
    metaTitle: str(seoInput.metaTitle, 160) || siteName,
    metaDescription: str(seoInput.metaDescription, 320),
    keywords: str(seoInput.keywords, 500),
    canonicalUrl: str(seoInput.canonicalUrl, 300),
    ogTitle: str(seoInput.ogTitle, 160),
    ogDescription: str(seoInput.ogDescription, 320),
    robots: str(seoInput.robots, 80) || "index, follow",
    googleSiteVerification: str(seoInput.googleSiteVerification, 200),
  };

  const db = await updateDb((draft: Settings) => {
    draft.siteName = siteName;
    draft.qrIssuer = qrIssuer;
    draft.logoText = logoText;
    draft.logoSvg = logoSvg;
    draft.faviconUrl = faviconUrl;
    draft.primaryColor = primaryColor;
    draft.accountMap = accountMap;
    draft.seo = seo;
    if (typeof body.newPassword === "string" && body.newPassword.length > 0) {
      if (body.newPassword.length < 6) throw new Error("Mật khẩu mới phải có ít nhất 6 ký tự.");
      draft.admin.passwordHash = hashPassword(body.newPassword);
      draft.admin.passwordUpdatedAt = new Date().toISOString();
    }
  });

  const { admin, visitorLog: _log, ...settings } = db;
  void _log;
  return NextResponse.json({ ok: true, settings });
}

