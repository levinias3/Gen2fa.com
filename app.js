/* Genkey — bản mẫu giao diện tĩnh, phong cách sáng.
   Mã TOTP hiển thị công khai, tự đổi theo chu kỳ 30 giây.
   Không gọi mạng, không backend. Danh sách "Mã đã check trên thiết bị"
   chỉ lưu tạm trên trình duyệt này bằng session cookie + Cache API (không lưu tài khoản cố định).
*/

const COOKIE_NAME = "genkey.checked.codes";
const CACHE_NAME = "genkey.device-checks";
const CACHE_URL = "/__genkey_checked_codes__";

const DEMO_KEYS = [
  { id: "k-github",     issuer: "GitHub",     account: "linh.nguyen@genkey.dev", secret: "JBSWY3DPEHPK3PXP",                   digits: 6, period: 30, tint: "#e8edf7" },
  { id: "k-google",     issuer: "Google",     account: "linh.nguyen@gmail.com",  secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", digits: 6, period: 30, tint: "#eaf3ff" },
  { id: "k-cloudflare", issuer: "Cloudflare", account: "ops@genkey.dev",         secret: "NB2W45DFOIZA======",                  digits: 6, period: 30, tint: "#fff1e6" },
  { id: "k-aws",        issuer: "AWS",        account: "prod-console",           secret: "MFRGGZDFMZTWQ2LK",                   digits: 6, period: 30, tint: "#edf6ec" },
  { id: "k-notion",     issuer: "Notion",     account: "work@genkey.dev",        secret: "ORSXG5A=",                            digits: 6, period: 30, tint: "#eceff4" },
  { id: "k-discord",    issuer: "Discord",    account: "linh#0482",              secret: "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP", digits: 8, period: 30, tint: "#edecff" },
];

/* --- Minimal SHA-1 + base32 for local TOTP (works even on file://) --- */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32ToBytes(input) {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, value = 0;
  const bytes = [];
  for (const ch of clean) {
    value = (value << 5) | BASE32_ALPHABET.indexOf(ch);
    bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return new Uint8Array(bytes);
}

function sha1(bytes) {
  const ml = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const msg = new Uint8Array(paddedLen);
  msg.set(bytes);
  msg[bytes.length] = 0x80;
  const view = new DataView(msg.buffer);
  view.setUint32(paddedLen - 8, Math.floor(ml / 0x100000000));
  view.setUint32(paddedLen - 4, ml >>> 0);

  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 80; i++) {
      const n = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = (n << 1) | (n >>> 31);
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i++) {
      let f, k;
      if (i < 20)      { f = (b & c) | (~b & d);         k = 0x5a827999; }
      else if (i < 40) { f = b ^ c ^ d;                  k = 0x6ed9eba1; }
      else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
      else             { f = b ^ c ^ d;                  k = 0xca62c1d6; }
      const temp = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) >>> 0;
      e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = temp;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }
  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  [h0, h1, h2, h3, h4].forEach((h, i) => outView.setUint32(i * 4, h));
  return out;
}

function totp(secret, digits = 6, period = 30, at = Date.now()) {
  const counter = Math.floor(at / 1000 / period);
  const counterBytes = new Uint8Array(8);
  new DataView(counterBytes.buffer).setUint32(4, counter);
  const key = base32ToBytes(secret);
  const msg = new Uint8Array(key.length + 8);
  msg.set(key); msg.set(counterBytes, key.length);
  const digest = sha1(msg);
  const offset = digest[19] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24) | (digest[offset + 1] << 16) |
                 (digest[offset + 2] << 8) | digest[offset + 3];
  return String(binary % (10 ** digits)).padStart(digits, "0");
}

function formatCode(raw) {
  const half = Math.ceil(raw.length / 2);
  return raw.slice(0, half) + " " + raw.slice(half);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, ch =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]
  );
}

function initials(issuer) {
  const words = (issuer || "?").trim().split(/[\s._-]+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (issuer || "?").slice(0, 2)).toUpperCase();
}

/* --- State --- */

/* --- Device-only storage: session cookie + browser Cache (no permanent account saving) --- */

function readCookie() {
  const match = document.cookie.split("; ").find(c => c.startsWith(COOKIE_NAME + "="));
  if (!match) return null;
  try { return JSON.parse(decodeURIComponent(match.slice(COOKIE_NAME.length + 1))); }
  catch (_) { return null; }
}

function writeCookie(data) {
  const value = encodeURIComponent(JSON.stringify(data));
  document.cookie = `${COOKIE_NAME}=${value}; path=/; SameSite=Lax`;
}

async function readCache() {
  if (!("caches" in window)) return null;
  try {
    const cache = await caches.open(CACHE_NAME);
    const res = await cache.match(CACHE_URL);
    return res ? await res.json() : null;
  } catch (_) { return null; }
}

async function writeCache(data) {
  if (!("caches" in window)) return;
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(CACHE_URL, new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } }));
  } catch (_) {}
}

function normalizeKey(k) {
  if (!k || typeof k.secret !== "string") return null;
  const secret = k.secret.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z2-7]+=*$/.test(secret)) return null;
  return {
    id: String(k.id || ("k-" + Math.random().toString(36).slice(2, 10))),
    issuer: String(k.issuer || "Mã nhập tay"),
    account: String(k.account || "Chỉ trên thiết bị này"),
    secret,
    digits: Number(k.digits) === 8 ? 8 : 6,
    period: Number(k.period) === 60 ? 60 : 30,
    tint: k.tint || "#e9eef7",
  };
}

async function loadKeys() {
  const fromCookie = readCookie();
  if (Array.isArray(fromCookie) && fromCookie.length) return fromCookie.map(normalizeKey).filter(Boolean);
  const fromCache = await readCache();
  if (Array.isArray(fromCache) && fromCache.length) {
    const list = fromCache.map(normalizeKey).filter(Boolean);
    if (list.length) { writeCookie(list); return list; }
  }
  return DEMO_KEYS.map(k => ({ ...k }));
}

let keys = [];
let selectedId = null;
let customSecret = "";
let searchTerm = "";
let toastTimer = null;
let listSignature = "";
const RING_CIRCUMFERENCE = 2 * Math.PI * 34;

const $ = (s) => document.querySelector(s);
const el = {
  accountList: $("#account-list"),
  search: $("#search"),
  cardAvatar: $("#card-avatar"),
  cardIssuer: $("#card-issuer"),
  cardAccount: $("#card-account"),
  codeDisplay: $("#code-display"),
  codeLabel: $("#code-label"),
  codeTimer: $("#code-timer"),
  codeValue: $("#code-value"),
  countdown: $("#countdown"),
  countdownProgress: $("#countdown-progress"),
  countdownNum: $("#countdown-num"),
  countdownFill: $("#countdown-fill"),
  copyBtn: $("#copy-btn"),
  liveStatus: $("#live-status"),
  metaGrid: $("#meta-grid"),
  qrCode: $("#qr-code"),
  qrDownloadBtn: $("#qr-download-btn"),
  keyInput: $("#key-input"),
  keyApplyBtn: $("#key-apply-btn"),
  keyHint: $("#key-hint"),
  toast: $("#toast"),
};

function save() {
  writeCookie(keys);
  writeCache(keys);
}

function toast(message) {
  el.toast.textContent = message;
  el.toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove("is-visible"), 2200);
}

function selectedKey() {
  if (customSecret) {
    return { id: "custom", issuer: "Mã nhập tay", account: "Chỉ trên thiết bị này", secret: customSecret, digits: 6, period: 30, tint: "#eaf3ff" };
  }
  return keys.find(k => k.id === selectedId) || keys[0] || null;
}

/* --- Render --- */

function renderAccounts(now) {
  const period = keys[0]?.period || 30;
  const remaining = period - (Math.floor(now / 1000) % period);
  const signature = JSON.stringify([
    searchTerm.trim().toLowerCase(), selectedId, remaining <= 5,
    keys.map(k => [k.id, k.issuer, k.account]),
  ]);
  if (signature === listSignature) return;
  listSignature = signature;

  const term = searchTerm.trim().toLowerCase();
  const visible = keys.filter(k =>
    !term || k.issuer.toLowerCase().includes(term) || k.account.toLowerCase().includes(term)
  );

  if (!visible.length) {
    el.accountList.innerHTML = `<li class="history-empty">Không tìm thấy mã phù hợp.</li>`;
    return;
  }

  el.accountList.innerHTML = visible.map(k => `
      <li>
        <button class="account-item${k.id === selectedId ? " is-selected" : ""}" data-id="${k.id}" type="button">
          <span class="account-item__avatar" style="--tint:${escapeHtml(k.tint || "#e9eef7")}">${escapeHtml(initials(k.issuer))}</span>
          <span class="account-item__body">
            <span class="account-item__name">${escapeHtml(k.issuer)}</span>
            <span class="account-item__sub">${escapeHtml(k.account)}</span>
          </span>
          <span class="account-item__meta"><span class="account-item__time">${formatCode(totp(k.secret, k.digits, k.period, now))}</span></span>
        </button>
      </li>`).join("");
}

/* --- Real scannable otpauth:// QR from the exact key being displayed --- */

let currentQrUri = "";

function otpauthUri(key) {
  const secret = key.secret.replace(/\s+/g, "").toUpperCase();
  const issuer = (key.issuer || "Genkey").trim();
  const account = (key.account || "Genkey").trim();
  const label = `${issuer}:${account}`;
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: String(key.digits || 6),
    period: String(key.period || 30),
    type: "totp",
  });
  return `otpauth://totp/${label
    .split("/").map(encodeURIComponent).join("/")
    .replace(/%3A/g, ":")}?${params.toString()}`;
}

function renderQr(key) {
  currentQrUri = otpauthUri(key);
  el.qrCode.innerHTML = "";
  el.qrDownloadBtn.disabled = false;
  try {
    const qr = window.qrcode(0, "M");
    qr.addData(currentQrUri);
    qr.make();
    el.qrCode.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    const svg = el.qrCode.querySelector("svg");
    if (svg) {
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", `Mã QR xác thực cho ${key.issuer} — ${key.account}`);
    }
  } catch (_) {
    el.qrCode.textContent = "Không tạo được QR cho Key này.";
    el.qrDownloadBtn.disabled = true;
    currentQrUri = "";
  }
}

function downloadQr() {
  if (!currentQrUri) return;
  const svg = el.qrCode.querySelector("svg");
  if (!svg) return;
  const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `genkey-${(selectedKey()?.issuer || "otp").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.svg`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast("Đã tải ảnh QR");
}

function renderSelected() {
  const key = selectedKey();
  if (!key) {
    el.cardAvatar.textContent = "—";
    el.cardIssuer.textContent = "Chưa có mã";
    el.cardAccount.textContent = "Dán Key để xem mã hoặc chọn mã đã check";
    el.metaGrid.innerHTML = "";
    el.qrCode.innerHTML = "";
    el.qrDownloadBtn.disabled = true;
    currentQrUri = "";
    el.copyBtn.disabled = true;
    el.codeValue.textContent = "••• •••";
    el.countdownNum.textContent = "—";
    el.countdownProgress.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
    el.countdownFill.style.width = "0%";
    el.codeTimer.textContent = "—";
    return;
  }
  el.copyBtn.disabled = false;

  const tint = key.tint || "#e9eef7";
  el.cardAvatar.textContent = initials(key.issuer);
  el.cardAvatar.style.setProperty("--tint", tint);
  el.cardIssuer.textContent = key.issuer;
  el.cardAccount.textContent = key.account;

  $("#foot-period").textContent = String(key.period);

  const rows = [
    ["Tài khoản", key.account],
    ["Key", key.secret.replace(/(.{4})/g, "$1 ").trim(), true],
  ];
  el.metaGrid.innerHTML = rows.map(([dt, dd, mono]) =>
    `<div><dt>${dt}</dt><dd class="${mono ? "is-mono" : ""}">${escapeHtml(dd)}</dd></div>`
  ).join("");

  renderQr(key);
  renderLive();
}

function currentCode(now = Date.now()) {
  const key = selectedKey();
  if (!key) return null;
  return {
    raw: totp(key.secret, key.digits, key.period, now),
    remaining: key.period - (Math.floor(now / 1000) % key.period),
    period: key.period,
  };
}

function renderLive() {
  const now = Date.now();
  const state = currentCode(now);

  if (state) {
    const expiring = state.remaining <= 5;
    const fraction = state.remaining / state.period;
    el.codeValue.classList.remove("is-placeholder");
    el.codeValue.textContent = formatCode(state.raw);
    el.codeLabel.textContent = "Mã xác thực một lần";
    el.codeTimer.textContent = `Đổi sau ${state.remaining}s`;
    el.countdownNum.textContent = String(state.remaining);
    el.countdownProgress.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - fraction));
    el.countdownFill.style.width = `${fraction * 100}%`;
    el.codeDisplay.classList.toggle("is-expiring", expiring);
    el.codeDisplay.classList.add("is-fresh");
    el.countdown.classList.toggle("is-expiring", expiring);
    el.liveStatus.classList.add("is-fresh");
    el.liveStatus.lastChild.textContent = "Đang chạy";
  } else {
    el.codeDisplay.classList.remove("is-fresh", "is-expiring");
    el.countdown.classList.remove("is-expiring");
    el.liveStatus.classList.remove("is-fresh");
    el.liveStatus.lastChild.textContent = "Chưa có khóa";
  }

  renderAccounts(now);
}

async function copyCode() {
  const state = currentCode();
  if (!state) return;
  try {
    await navigator.clipboard.writeText(state.raw);
    toast("Đã sao chép mã");
  } catch (_) {
    toast("Trình duyệt không cho phép sao chép ở đây");
  }
}

function setKeyError(message) {
  el.keyInput.classList.toggle("is-error", !!message);
  el.keyHint.classList.toggle("is-error", !!message);
  el.keyHint.textContent = message || "Mã xác thực sẽ hiện ngay bên dưới khi Key hợp lệ.";
}

function applyKeyInput() {
  const raw = el.keyInput.value.trim().replace(/\s+/g, "").toUpperCase();
  if (!raw) {
    customSecret = "";
    setKeyError("");
  } else if (!/^[A-Z2-7]+=*$/.test(raw)) {
    setKeyError("Key chỉ dùng các ký tự A–Z và 2–7.");
    return;
  } else {
    customSecret = raw;
    setKeyError("");
  }
  listSignature = "";
  renderSelected();
  toast(customSecret ? "Đã cập nhật mã từ Key" : "Đang dùng mã đã check trên thiết bị");
}

el.keyApplyBtn.addEventListener("click", applyKeyInput);
el.keyInput.addEventListener("input", () => {
  const raw = el.keyInput.value.trim().replace(/\s+/g, "").toUpperCase();
  if (!raw || /^[A-Z2-7]+=*$/.test(raw)) {
    customSecret = raw;
    setKeyError("");
    listSignature = "";
    renderSelected();
  } else {
    setKeyError("Key chỉ dùng các ký tự A–Z và 2–7.");
  }
});
el.keyInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); applyKeyInput(); }
});

/* --- Navigation --- */

el.search.addEventListener("input", (e) => {
  searchTerm = e.target.value;
  listSignature = "";
  renderAccounts(Date.now());
});

el.accountList.addEventListener("click", (e) => {
  const btn = e.target.closest(".account-item");
  if (!btn) return;
  selectedId = btn.dataset.id;
  customSecret = "";
  el.keyInput.value = "";
  setKeyError("");
  listSignature = "";
  renderSelected();
});

/* --- Interactions --- */

el.qrDownloadBtn.addEventListener("click", downloadQr);
el.copyBtn.addEventListener("click", copyCode);

$("#remove-btn").addEventListener("click", () => {
  const key = selectedKey();
  if (!key) return;
  if (!confirm(`Xóa mã ${key.issuer} (${key.account}) khỏi thiết bị này?`)) return;
  keys = keys.filter(k => k.id !== key.id);
  selectedId = keys[0]?.id || null;
  save();
  renderSelected();
  renderLive();
  toast("Đã xóa mã khỏi thiết bị");
});

/* Boot */
(async function boot() {
  keys = await loadKeys();
  selectedId = keys[0]?.id || null;
  writeCookie(keys);
  renderSelected();
  renderLive();
  setInterval(renderLive, 250);
})();
