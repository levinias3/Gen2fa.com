import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { put, get, del, list } from "@vercel/blob";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "genkey-db.json");
const BLOB_KEY = "genkey-db.json";

export type SeoSettings = {
  metaTitle: string;
  metaDescription: string;
  keywords: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  robots: string;
  googleSiteVerification: string;
};

export type Settings = {
  siteName: string;
  qrIssuer: string; // Name saved in authenticator apps when scanning the QR
  logoText: string;
  logoSvg: string; // URL of uploaded logo, inline SVG markup or image URL
  faviconUrl: string;
  primaryColor: string;
  accountMap: Record<string, string>; // Base32 key -> real account email/label for that key
  seo: SeoSettings;
  admin: {
    username: string;
    passwordHash: string; // scrypt salt:hash
    passwordUpdatedAt: string;
  };
  visitorLog: VisitorEvent[];
};

export type VisitorEvent = {
  id: string;
  time: string; // ISO
  path: string;
  referrer: string;
  country: string;
  browser: string;
  device: "Desktop" | "Mobile" | "Tablet";
  ipHash: string;
  isBot: boolean;
};

export type DailyStat = { date: string; visitors: number; views: number };

const DEFAULT_SETTINGS: Settings = {
  siteName: "Genkey",
  qrIssuer: "Gen2fa.com",
  logoText: "Genkey",
  logoSvg: "",
  faviconUrl: "",
  primaryColor: "#2e7cf6",
  accountMap: {},
  seo: {
    metaTitle: "Genkey — Mã xác thực 2FA & QR otpauth",
    metaDescription: "Tạo mã xác thực một lần TOTP chuẩn RFC 6238 và mã QR để quét bằng điện thoại. Đơn giản, nhanh, chỉ trên thiết bị của bạn.",
    keywords: "2FA, TOTP, otpauth, QR code, xác thực hai yếu tố, Genkey, authenticator",
    canonicalUrl: "",
    ogTitle: "Genkey — Mã xác thực 2FA",
    ogDescription: "Sinh mã 2FA thật và QR otpauth:// cho ứng dụng xác thực trên điện thoại.",
    robots: "index, follow",
    googleSiteVerification: "",
  },
  admin: {
    username: "admin",
    passwordHash: hashPassword("Genkey@2026"),
    passwordUpdatedAt: new Date().toISOString(),
  },
  visitorLog: [],
};

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expected] = stored.split(":");
  if (!salt || !expected) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expected, "hex");
  return derived.length === expectedBuf.length && crypto.timingSafeEqual(derived, expectedBuf);
}

function normalize(raw: Partial<Settings>): Settings {
  const accountMap: Record<string, string> = {};
  if (raw.accountMap && typeof raw.accountMap === "object") {
    for (const [k, v] of Object.entries(raw.accountMap)) {
      const key = k.replace(/[\s=]+/g, "").toUpperCase();
      const val = typeof v === "string" ? v.trim().slice(0, 120) : "";
      if (key && val) accountMap[key] = val;
    }
  }
  return {
    ...structuredClone(DEFAULT_SETTINGS),
    ...raw,
    accountMap,
    seo: { ...DEFAULT_SETTINGS.seo, ...(raw.seo || {}) },
    admin: { ...DEFAULT_SETTINGS.admin, ...(raw.admin || {}) },
    visitorLog: Array.isArray(raw.visitorLog) ? raw.visitorLog : [],
  };
}

function blobEnabled(): boolean {
  return !!process.env.BLOB_READ_WRITE_TOKEN;
}

function readLocal(): Settings {
  try {
    if (!fs.existsSync(DB_PATH)) return structuredClone(DEFAULT_SETTINGS);
    return normalize(JSON.parse(fs.readFileSync(DB_PATH, "utf8")));
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

async function readBlob(): Promise<Settings | null> {
  try {
    const info = await get(BLOB_KEY, { access: "public", token: process.env.BLOB_READ_WRITE_TOKEN, useCache: false });
    if (!info || info.statusCode !== 200) return null;
    return normalize(JSON.parse(await new Response(info.stream).text()));
  } catch {
    return null;
  }
}

export async function readDb(): Promise<Settings> {
  if (blobEnabled()) {
    const blob = await readBlob();
    if (blob) return blob;
    const seed = readLocal();
    await put(BLOB_KEY, JSON.stringify(seed), {
      access: "public",
      token: process.env.BLOB_READ_WRITE_TOKEN,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    return seed;
  }
  return readLocal();
}

let writeQueue: Promise<void> = Promise.resolve();

export async function updateDb(mutator: (db: Settings) => void): Promise<Settings> {
  const db = await readDb();
  mutator(db);
  const snapshot = JSON.stringify(db, null, 2);
  if (blobEnabled()) {
    writeQueue = writeQueue
      .then(() => put(BLOB_KEY, snapshot, {
        access: "public",
        token: process.env.BLOB_READ_WRITE_TOKEN,
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      }))
      .then(() => {})
      .catch(() => {});
  } else {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(DB_PATH, snapshot, "utf8");
    } catch {}
  }
  return db;
}

export async function appendVisit(event: VisitorEvent) {
  await updateDb(db => {
    db.visitorLog.push(event);
    if (db.visitorLog.length > 20000) db.visitorLog = db.visitorLog.slice(-20000);
  });
}

export async function publicSettings() {
  const { admin: _admin, visitorLog: _log, ...pub } = await readDb();
  void _admin; void _log;
  return pub;
}

/** Upload an image to Vercel Blob; falls back to /api/uploads/<name> when running locally. */
export async function saveUpload(filename: string, body: Buffer, contentType: string): Promise<string> {
  if (blobEnabled()) {
    const blob = await put(`logos/${filename}`, body, {
      access: "public",
      token: process.env.BLOB_READ_WRITE_TOKEN,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType,
    });
    return blob.url;
  }
  fs.mkdirSync(path.join(process.cwd(), "public", "uploads"), { recursive: true });
  await fs.promises.writeFile(path.join(process.cwd(), "public", "uploads", filename), body);
  return `/api/uploads/${filename}`;
}

export async function deleteBlobByUrl(url: string) {
  if (!blobEnabled()) return;
  try {
    const { blobs } = await list({ prefix: "", token: process.env.BLOB_READ_WRITE_TOKEN });
    const match = blobs.find(b => b.url === url);
    if (match) await del(match.url, { token: process.env.BLOB_READ_WRITE_TOKEN });
  } catch {}
}
