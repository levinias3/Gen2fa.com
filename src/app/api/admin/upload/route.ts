import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/src/lib/admin/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 3 * 1024 * 1024;
const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

const MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
};

function detectMime(buf: Buffer): string | null {
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (buf.subarray(0, 6).toString("ascii").startsWith("GIF8")) return "image/gif";
  if (buf.subarray(0, 4).equals(Buffer.from([0x00, 0x00, 0x01, 0x00]))) return "image/x-icon";
  const head = buf.subarray(0, 512).toString("utf8").trimStart();
  if (/^<svg[\s>]/i.test(head)) return "image/svg+xml";
  return null;
}

export async function POST(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  let form: FormData;
  try { form = await request.formData(); } catch {
    return NextResponse.json({ error: "Không đọc được tệp tải lên." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Vui lòng chọn một ảnh." }, { status: 400 });
  if (file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Ảnh phải dưới 3MB." }, { status: 400 });
  }
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = detectMime(buf);
  if (!mime || !MIME_EXT[mime]) {
    return NextResponse.json({ error: "Chỉ hỗ trợ PNG, JPG, WebP, GIF, SVG hoặc ICO." }, { status: 400 });
  }
  const ext = MIME_EXT[mime];
  if (mime === "image/svg+xml" && /<script|onload=|onerror=/i.test(buf.toString("utf8"))) {
    return NextResponse.json({ error: "SVG chứa mã không an toàn." }, { status: 400 });
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const filename = `logo-${crypto.randomBytes(8).toString("hex")}.${ext}`;
  await fs.writeFile(path.join(UPLOAD_DIR, filename), buf);

  const url = `/api/uploads/${filename}`;
  return NextResponse.json({ ok: true, url, mime, size: buf.length });
}
