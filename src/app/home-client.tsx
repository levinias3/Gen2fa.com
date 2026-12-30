"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type CodeResult = {
  code: string;
  formattedCode: string;
  digits: number;
  period: number;
  remaining: number;
  expiresAt: number;
  otpauthUri: string;
};

type QrResult = { uri: string; svg: string };

const RING_CIRCUMFERENCE = 2 * Math.PI * 34;

function formatCode(raw: string) {
  const half = Math.ceil(raw.length / 2);
  return raw.slice(0, half) + " " + raw.slice(half);
}

export default function HomeClient({ siteName, logoText, logoSvg, qrIssuer }: { siteName: string; logoText: string; logoSvg: string; qrIssuer: string }) {
  const [keyInput, setKeyInput] = useState("");
  const [accountInput, setAccountInput] = useState("");
  const [secret, setSecret] = useState("");
  const [keyError, setKeyError] = useState("");
  const [code, setCode] = useState<CodeResult | null>(null);
  const [qr, setQr] = useState<QrResult | null>(null);
  const [apiError, setApiError] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  // Countdown state updated on every animation frame; smooth bar + integer seconds.
  const [remaining, setRemaining] = useState(30);
  const [fraction, setFraction] = useState(1);
  const expiresAtRef = useRef<number | null>(null);
  const periodRef = useRef(30);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fetchSeq = useRef(0);
  const qrSeq = useRef(0);
  const refreshRef = useRef<() => void>(() => {});

  const toast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMessage(""), 2200);
  }, []);

  const handleKeyInput = (value: string) => {
    setKeyInput(value);
    const raw = value.trim().replace(/\s+/g, "").toUpperCase();
    if (!raw || /^[A-Z2-7]+=*$/.test(raw)) {
      setSecret(raw);
      setKeyError("");
    } else {
      setKeyError("Key chỉ dùng các ký tự A–Z và 2–7.");
    }
  };

  const applyKeyInput = () => {
    const raw = keyInput.trim().replace(/\s+/g, "").toUpperCase();
    if (!raw) {
      setSecret("");
      setKeyError("");
      toast("Đã xóa Key");
    } else if (!/^[A-Z2-7]+=*$/.test(raw)) {
      setKeyError("Key chỉ dùng các ký tự A–Z và 2–7.");
    } else {
      setSecret(raw);
      setKeyError("");
      toast("Đã cập nhật mã từ Key");
    }
  };

  const fetchCode = useCallback(async () => {
    if (!secret) {
      setCode(null);
      setApiError("");
      expiresAtRef.current = null;
      return;
    }
    const seq = ++fetchSeq.current;
    try {
      const res = await fetch("/api/codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret }),
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lỗi máy chủ");
      if (seq !== fetchSeq.current) return;
      const newCode: CodeResult = data.code;
      setCode(newCode);
      setApiError("");
      periodRef.current = newCode.period;
      // Anchor the countdown to the server's expiry timestamp, adjusted for local clock offset.
      expiresAtRef.current = newCode.expiresAt - (Date.now() - data.serverTime);
    } catch (err) {
      if (seq === fetchSeq.current) {
        setApiError(err instanceof Error ? err.message : "Không kết nối được máy chủ");
      }
    }
  }, [secret]);

  refreshRef.current = fetchCode;

  // Fetch immediately when the key changes.
  useEffect(() => {
    fetchCode();
  }, [fetchCode]);

  // Single smooth animation loop: decrements 1s at a time and refreshes only at 0.
  useEffect(() => {
    if (!code) {
      expiresAtRef.current = null;
      setRemaining(30);
      setFraction(1);
      return;
    }
    let frame = 0;
    let lastSecond = -1;
    const tick = () => {
      const expiresAt = expiresAtRef.current;
      if (expiresAt === null) return;
      const period = periodRef.current;
      const msLeft = expiresAt - Date.now();
      if (msLeft <= 0) {
        setRemaining(0);
        setFraction(0);
        refreshRef.current();
        return;
      }
      const ratio = Math.min(1, msLeft / (period * 1000));
      const secs = Math.ceil(msLeft / 1000);
      setFraction(ratio);
      if (secs !== lastSecond) {
        lastSecond = secs;
        setRemaining(secs);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [code]);

  // Backend generates the exact scannable otpauth:// QR for this same key.
  useEffect(() => {
    if (!secret) { setQr(null); return; }
    let cancelled = false;
    const seq = ++qrSeq.current;
    (async () => {
      try {
        const res = await fetch("/api/qr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            secret,
            issuer: qrIssuer,
            account: accountInput.trim() || qrIssuer,
            digits: 6,
            period: 30,
          }),
          cache: "no-store",
        });
        const data = await res.json();
        if (res.ok && !cancelled && seq === qrSeq.current) setQr(data);
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [secret, accountInput, qrIssuer]);

  const copyCode = async () => {
    if (!code) return;
    const value = code.code;
    let copied = false;

    // Modern Clipboard API (needs focus/permission); fall back to execCommand for embedded webviews.
    try {
      await navigator.clipboard.writeText(value);
      copied = true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = value;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        copied = document.execCommand("copy");
        ta.remove();
      } catch {}
    }

    if (copied) {
      toast(`Đã sao chép mã ${formatCode(value)}`);
    } else {
      selectCode();
      toast(`Đã bôi đen mã ${formatCode(value)} — nhấn Ctrl+C để sao chép`);
    }
  };

  const selectCode = () => {
    const node = document.querySelector<HTMLOutputElement>("#code-value");
    if (!node) return;
    const range = document.createRange();
    range.selectNodeContents(node);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    node.focus();
  };

  const downloadQr = () => {
    if (!qr?.svg) return;
    const blob = new Blob([qr.svg], { type: "image/svg+xml;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "genkey-otp.svg";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Đã tải ảnh QR");
  };

  const period = code?.period || 30;
  const expiring = !!code && remaining <= 5;
  const displayedCode = code ? formatCode(code.code) : "••• •••";

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          {logoSvg ? (
            /^<svg[\s>]|^data:image\//i.test(logoSvg) ? (
              <div className="brand__logo brand__logo--custom" aria-hidden="true" dangerouslySetInnerHTML={{ __html: logoSvg }} />
            ) : (
              <div className="brand__logo brand__logo--custom"><img src={logoSvg} alt="" aria-hidden="true" /></div>
            )
          ) : (
            <div className="brand__logo" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <rect x="3.5" y="3.5" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="2" />
                <rect x="13.5" y="3.5" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="2" />
                <rect x="3.5" y="13.5" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="2" />
                <path d="M14 14h3v3h-3zM18.5 18.5H21V21h-2.5zM14 19h2v2h-2zM19 14h2v2h-2z" fill="currentColor" />
              </svg>
            </div>
          )}
          <span>{logoText || siteName}</span>
        </div>
      </header>

      <div className="workspace workspace--single">
        <main className="main">
          <div className="view">
            <div className="main__head">
              <div>
                <h1>Mã xác thực trực tiếp</h1>
                <p>Dán Key Base32 để xem mã 2FA và mã QR, tự đổi sau mỗi 30 giây.</p>
              </div>
              <div className={`pill${code ? " is-fresh" : ""}`} id="live-status">
                <span className="pill__dot" />
                {apiError ? "Lỗi máy chủ" : code ? "Đang chạy" : "Chưa có Key"}
              </div>
            </div>

            <section className="key-input-card" aria-label="Nhập Key">
              <label className="key-input-card__label" htmlFor="key-input">Nhập Key</label>
              <div className="key-input-card__row">
                <input
                  id="key-input"
                  type="text"
                  className={keyError ? "is-error" : ""}
                  placeholder="Dán khóa Base32, ví dụ JBSWY3DPEHPK3PXP"
                  value={keyInput}
                  onChange={e => handleKeyInput(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); applyKeyInput(); } }}
                  autoComplete="off"
                  spellCheck={false}
                  aria-describedby="key-hint"
                />
                <button className="btn btn--primary" id="key-apply-btn" onClick={applyKeyInput} type="button">Lấy mã</button>
              </div>
              <p className={`key-input-card__hint${keyError ? " is-error" : ""}`} id="key-hint">
                {keyError || (apiError ? `Máy chủ: ${apiError}` : "Mã xác thực sẽ hiện ngay bên dưới khi Key hợp lệ.")}
              </p>
              <div className="key-input-card__account">
                <label htmlFor="account-input">Tài khoản của Key</label>
                <input
                  id="account-input"
                  type="text"
                  placeholder="Ví dụ: dragonoverson@gmail.com"
                  value={accountInput}
                  onChange={e => setAccountInput(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                />
                <small>Tên tài khoản này sẽ hiển thị ở «Chi tiết khóa» và được lưu khi quét QR vào ứng dụng xác thực.</small>
              </div>
            </section>

            <section className="code-card" aria-label="Mã xác thực">
              <div className={`code-display${code ? " is-fresh" : ""}${expiring ? " is-expiring" : ""}`} id="code-display">
                {code && (
                  <div className="code-display__label">
                    <span id="code-label">Mã xác thực một lần</span>
                    <span className="code-display__timer" id="code-timer">Đổi sau {remaining}s</span>
                  </div>
                )}

                <div className="code-display__main">
                  <output className={`code-display__value${code ? "" : " is-placeholder"}`} id="code-value" aria-live="polite">{displayedCode}</output>
                  {code && (
                    <div className={`countdown${expiring ? " is-expiring" : ""}`} id="countdown" role="timer" aria-label="Thời gian còn lại của mã">
                      <svg className="countdown__ring" viewBox="0 0 80 80" aria-hidden="true">
                        <circle className="countdown__track" cx="40" cy="40" r="34" />
                        <circle className="countdown__progress" id="countdown-progress" cx="40" cy="40" r="34" style={{ strokeDashoffset: RING_CIRCUMFERENCE * (1 - fraction) }} />
                      </svg>
                      <span className="countdown__num" id="countdown-num">{remaining}</span>
                    </div>
                  )}
                </div>

                {code && (
                  <div className="countdown__bar" aria-hidden="true">
                    <div className="countdown__fill" id="countdown-fill" style={{ width: `${fraction * 100}%` }} />
                  </div>
                )}
              </div>

              <div className="code-card__actions">
                <button className="btn btn--soft" id="copy-btn" onClick={copyCode} disabled={!code} type="button">
                  <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="7" y="7" width="9" height="9" rx="1.6" stroke="currentColor" strokeWidth="1.6" /><path d="M13 7V4.6A1.6 1.6 0 0 0 11.4 3h-6.8A1.6 1.6 0 0 0 3 4.6v6.8A1.6 1.6 0 0 0 4.6 13H7" stroke="currentColor" strokeWidth="1.6" /></svg>
                  Sao chép mã
                </button>
              </div>
            </section>

            <section className="meta-card">
              <div className="meta-card__head">
                <h3>Chi tiết khóa</h3>
                <span className="meta-card__tag">Cùng 1 Key gốc với mã đang hiển thị</span>
              </div>
              <div className="meta-card__body">
                <dl className="meta-grid" id="meta-grid">
                  <div><dt>Tài khoản</dt><dd>{accountInput.trim() || "—"}</dd></div>
                  <div><dt>Key</dt><dd className="is-mono">{secret ? secret.replace(/(.{4})/g, "$1 ").trim() : "—"}</dd></div>
                </dl>
                <div className="qr-panel" aria-label="Mã QR để quét bằng điện thoại">
                  <div className="qr-panel__box" id="qr-code" dangerouslySetInnerHTML={{ __html: qr?.svg || "" }} />
                  <div className="qr-panel__info">
                    <strong>Quét QR bằng điện thoại</strong>
                    <p>Mở ứng dụng xác thực (Google Authenticator, Microsoft Authenticator, Authy…) rồi quét mã này để thêm đúng Key gốc đang hiển thị bên trái.</p>
                    <button className="btn btn--soft" id="qr-download-btn" onClick={downloadQr} disabled={!qr?.svg} type="button">Tải ảnh QR</button>
                  </div>
                </div>
              </div>
              <div className="meta-card__foot">
                <span>Mã tự đổi sau mỗi <span id="foot-period">{period}</span> giây</span>
              </div>
            </section>
          </div>
        </main>
      </div>

      <div className={`toast${toastMessage ? " is-visible" : ""}`} id="toast" role="status" aria-live="polite">{toastMessage}</div>
    </div>
  );
}
