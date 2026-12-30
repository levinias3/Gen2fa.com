import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "genkey-db.json");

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
  logoSvg: string; // inline SVG markup or data URL; empty = default Genkey QR mark
  faviconUrl: string;
  primaryColor: string;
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

function ensureDb(): Settings {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_SETTINGS, null, 2), "utf8");
    return structuredClone(DEFAULT_SETTINGS);
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
    return {
      ...structuredClone(DEFAULT_SETTINGS),
      ...parsed,
      seo: { ...DEFAULT_SETTINGS.seo, ...(parsed.seo || {}) },
      admin: { ...DEFAULT_SETTINGS.admin, ...(parsed.admin || {}) },
      visitorLog: Array.isArray(parsed.visitorLog) ? parsed.visitorLog : [],
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

let writeQueue: Promise<void> = Promise.resolve();

export function readDb(): Settings {
  return ensureDb();
}

export function updateDb(mutator: (db: Settings) => void): Settings {
  const db = readDb();
  mutator(db);
  const snapshot = JSON.stringify(db, null, 2);
  writeQueue = writeQueue
    .then(() => fs.promises.writeFile(DB_PATH, snapshot, "utf8"))
    .catch(() => {});
  return db;
}

export function appendVisit(event: VisitorEvent) {
  updateDb(db => {
    db.visitorLog.push(event);
    // Cap at 20,000 events so the JSON file stays fast.
    if (db.visitorLog.length > 20000) db.visitorLog = db.visitorLog.slice(-20000);
  });
}

export function publicSettings() {
  const { admin: _admin, visitorLog: _log, ...pub } = readDb();
  void _admin; void _log;
  return pub;
}
