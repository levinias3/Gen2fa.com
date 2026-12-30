/* Genkey — bản mẫu giao diện tĩnh, phong cách sáng.
   Mã TOTP của mọi tài khoản hiển thị công khai, tự đổi theo chu kỳ 30 giây.
   Không gọi mạng, không backend, không mã hóa. Chỉ dùng khóa mẫu để thử.
*/

const STORE_KEY = "genkey.prototype.keys.v2";

const DEMO_KEYS = [
  { id: "k-github",     issuer: "GitHub",     account: "linh.nguyen@genkey.dev", secret: "JBSWY3DPEHPK3PXP",                   digits: 6, period: 30, pinned: true,  tint: "#e8edf7" },
  { id: "k-google",     issuer: "Google",     account: "linh.nguyen@gmail.com",  secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", digits: 6, period: 30, pinned: false, tint: "#eaf3ff" },
  { id: "k-cloudflare", issuer: "Cloudflare", account: "ops@genkey.dev",         secret: "NB2W45DFOIZA======",                  digits: 6, period: 30, pinned: true,  tint: "#fff1e6" },
  { id: "k-aws",        issuer: "AWS",        account: "prod-console",           secret: "MFRGGZDFMZTWQ2LK",                   digits: 6, period: 30, pinned: false, tint: "#edf6ec" },
  { id: "k-notion",     issuer: "Notion",     account: "work@genkey.dev",        secret: "ORSXG5A=",                            digits: 6, period: 30, pinned: false, tint: "#eceff4" },
  { id: "k-discord",    issuer: "Discord",    account: "linh#0482",              secret: "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP", digits: 8, period: 30, pinned: false, tint: "#edecff" },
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

function loadKeys() {
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch (_) {}
  return DEMO_KEYS.map(k => ({ ...k }));
}

let keys = loadKeys();
let selectedId = keys[0]?.id || null;
let customSecret = "";
let searchTerm = "";
let filter = "all";
let activeView = "codes";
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
  pinBtn: $("#pin-btn"),
  liveStatus: $("#live-status"),
  metaGrid: $("#meta-grid"),
  keyInput: $("#key-input"),
  keyApplyBtn: $("#key-apply-btn"),
  keyHint: $("#key-hint"),
  toast: $("#toast"),
  importInput: $("#import-input"),
};

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(keys)); } catch (_) {}
}

function toast(message) {
  el.toast.textContent = message;
  el.toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove("is-visible"), 2200);
}

function selectedKey() {
  if (customSecret) {
    return { id: "custom", issuer: "Key nhập tay", account: "Nhập trực tiếp", secret: customSecret, digits: 6, period: 30, pinned: false, tint: "#eaf3ff" };
  }
  return keys.find(k => k.id === selectedId) || keys[0] || null;
}

function makeId() { return "k-" + Math.random().toString(36).slice(2, 10); }

/* --- Render --- */

function renderAccounts(now) {
  const period = keys[0]?.period || 30;
  const remaining = period - (Math.floor(now / 1000) % period);
  const signature = JSON.stringify([
    filter, searchTerm.trim().toLowerCase(), selectedId, remaining <= 5,
    keys.map(k => [k.id, k.issuer, k.account, k.pinned]),
  ]);
  if (signature === listSignature) return;
  listSignature = signature;

  const term = searchTerm.trim().toLowerCase();
  const visible = keys.filter(k => {
    if (filter === "favorites" && !k.pinned) return false;
    return !term || k.issuer.toLowerCase().includes(term) || k.account.toLowerCase().includes(term);
  });

  if (!visible.length) {
    el.accountList.innerHTML = `<li class="history-empty">Không tìm thấy tài khoản phù hợp.</li>`;
    return;
  }

  el.accountList.innerHTML = visible.map(k => {
    const meta = k.pinned
      ? `<span class="account-item__pin" title="Đã ghim">★</span>`
      : `<span class="account-item__time">${formatCode(totp(k.secret, k.digits, k.period, now))}</span>`;
    return `
      <li>
        <button class="account-item${k.id === selectedId ? " is-selected" : ""}" data-id="${k.id}" type="button">
          <span class="account-item__avatar" style="--tint:${escapeHtml(k.tint || "#e9eef7")}">${escapeHtml(initials(k.issuer))}</span>
          <span class="account-item__body">
            <span class="account-item__name">${escapeHtml(k.issuer)}</span>
            <span class="account-item__sub">${escapeHtml(k.account)}</span>
          </span>
          <span class="account-item__meta">${meta}</span>
        </button>
      </li>`;
  }).join("");
}

function renderSelected() {
  const key = selectedKey();
  if (!key) {
    el.cardAvatar.textContent = "—";
    el.cardIssuer.textContent = "Chưa có tài khoản";
    el.cardAccount.textContent = "Dán Key để xem mã hoặc chọn tài khoản";
    el.metaGrid.innerHTML = "";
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
  el.pinBtn.classList.toggle("is-pinned", !!key.pinned);

  const rows = [
    ["Tài khoản", key.account],
    ["Key", key.secret.replace(/(.{4})/g, "$1 ").trim(), true],
  ];
  el.metaGrid.innerHTML = rows.map(([dt, dd, mono]) =>
    `<div><dt>${dt}</dt><dd class="${mono ? "is-mono" : ""}">${escapeHtml(dd)}</dd></div>`
  ).join("");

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
  toast(customSecret ? "Đã cập nhật mã từ Key" : "Đang dùng tài khoản đã lưu");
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

function setView(view) {
  activeView = view;
  document.querySelectorAll(".tab").forEach(tab =>
    tab.classList.toggle("is-active", tab.dataset.view === view)
  );
  document.querySelectorAll(".view").forEach(panel =>
    panel.hidden = panel.dataset.panel !== view
  );
}

document.querySelectorAll(".tab").forEach(tab =>
  tab.addEventListener("click", () => setView(tab.dataset.view))
);

document.querySelectorAll(".segment").forEach(seg =>
  seg.addEventListener("click", () => {
    filter = seg.dataset.filter;
    document.querySelectorAll(".segment").forEach(s => s.classList.toggle("is-active", s === seg));
    renderAccounts(Date.now());
  })
);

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
  setView("codes");
  renderSelected();
});

/* --- Interactions --- */

el.copyBtn.addEventListener("click", copyCode);

function togglePin() {
  const key = selectedKey();
  if (!key) return;
  key.pinned = !key.pinned;
  save();
  renderSelected();
  toast(key.pinned ? "Đã ghim tài khoản" : "Đã bỏ ghim tài khoản");
}
el.pinBtn.addEventListener("click", togglePin);

$("#remove-btn").addEventListener("click", () => {
  const key = selectedKey();
  if (!key) return;
  if (!confirm(`Xóa ${key.issuer} (${key.account}) khỏi thiết bị này?`)) return;
  keys = keys.filter(k => k.id !== key.id);
  selectedId = keys[0]?.id || null;
  save();
  renderSelected();
  renderLive();
  toast("Đã xóa tài khoản");
});

/* Settings */

$("#export-btn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(keys, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "genkey-keys.json";
  a.click();
  URL.revokeObjectURL(a.href);
  toast("Đã xuất JSON để thử nghiệm");
});

$("#import-btn").addEventListener("click", () => el.importInput.click());

el.importInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const list = Array.isArray(parsed) ? parsed : parsed.keys;
    if (!Array.isArray(list)) throw new Error("bad format");
    const valid = list.filter(k => k && typeof k.secret === "string" && /^[A-Z2-7]+=*$/i.test(k.secret.replace(/\s+/g, "")));
    if (!valid.length) throw new Error("no valid keys");
    for (const k of valid) {
      keys.push({
        id: makeId(),
        issuer: String(k.issuer || "Chưa đặt tên"),
        account: String(k.account || "Tài khoản"),
        secret: k.secret.replace(/\s+/g, "").toUpperCase(),
        digits: Number(k.digits) === 8 ? 8 : 6,
        period: Number(k.period) === 60 ? 60 : 30,
        pinned: !!k.pinned,
        tint: k.tint || "#e9eef7",
      });
    }
    selectedId = keys[keys.length - 1].id;
    save(); renderSelected();
    toast(`Đã nhập ${valid.length} khóa`);
  } catch (_) {
    toast("Không đọc được tệp — cần tệp JSON của Genkey");
  }
  e.target.value = "";
});

/* Boot */
renderSelected();
renderLive();
setInterval(renderLive, 250);
