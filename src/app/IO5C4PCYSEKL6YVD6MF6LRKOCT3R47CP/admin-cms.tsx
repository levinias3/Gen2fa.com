"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type SeoSettings = {
  metaTitle: string;
  metaDescription: string;
  keywords: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  robots: string;
  googleSiteVerification: string;
};

type Settings = {
  siteName: string;
  qrIssuer: string;
  logoText: string;
  logoSvg: string;
  faviconUrl: string;
  primaryColor: string;
  accountMap: Record<string, string>;
  seo: SeoSettings;
};

type Analytics = {
  range: number;
  totalViews: number;
  totalUnique: number;
  totalReal: number;
  bots: number;
  chart: { date: string; visitors: number; views: number }[];
  browsers: { name: string; value: number }[];
  devices: { name: string; value: number }[];
  countries: { name: string; value: number }[];
  referrers: { name: string; value: number }[];
  paths: { name: string; value: number }[];
  recent: { id: string; time: string; path: string; referrer: string; country: string; browser: string; device: string; isBot: boolean }[];
};

type Section = "overview" | "branding" | "seo" | "analytics" | "visitors";
type Range = "today" | "7days" | "30days" | "90days";

const DEFAULT_SETTINGS: Settings = {
  siteName: "Genkey",
  qrIssuer: "Gen2fa.com",
  logoText: "Genkey",
  logoSvg: "",
  faviconUrl: "",
  primaryColor: "#2e7cf6",
  accountMap: {},
  seo: {
    metaTitle: "", metaDescription: "", keywords: "", canonicalUrl: "",
    ogTitle: "", ogDescription: "", robots: "index, follow", googleSiteVerification: "",
  },
};

function pct(now: number, prev: number): string {
  if (prev === 0) return now > 0 ? "+100%" : "0%";
  const p = Math.round(((now - prev) / prev) * 100);
  return p >= 0 ? `+${p}%` : `${p}%`;
}

function formatDay(date: string): string {
  const d = new Date(date + "T00:00:00");
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function AdminCms() {
  const [section, setSection] = useState<Section>("overview");
  const [range, setRange] = useState<Range>("30days");
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [savedSettings, setSavedSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [username, setUsername] = useState("admin");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);
  const [logoMode, setLogoMode] = useState<"default" | "upload" | "svg" | "url">("default");
  const [logoPreview, setLogoPreview] = useState("");
  const [uploading, setUploading] = useState(false);
  const [accountMapText, setAccountMapText] = useState("");

  const mapToText = (m: Record<string, string> = {}) => Object.entries(m).map(([k, v]) => `${k}=${v}`).join("\n");
  const textToMap = (text: string): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const line of text.split(/\r?\n/)) {
      const idx = line.indexOf("=");
      if (idx < 1) continue;
      const key = line.slice(0, idx).replace(/[\s=]+/g, "").toUpperCase();
      const val = line.slice(idx + 1).trim().slice(0, 120);
      if (/^[A-Z2-7]{6,128}$/.test(key) && val) out[key] = val;
    }
    return out;
  };

  const showToast = useCallback((text: string, ok = true) => {
    setToast({ text, ok });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const loadSettings = useCallback(async () => {
    const res = await fetch("/api/IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP/settings", { cache: "no-store" });
    if (res.status === 401) { window.location.href = "/IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP/login"; return; }
    if (!res.ok) return;
    const data = await res.json();
    setSettings(data.settings);
    setSavedSettings(data.settings);
    setAccountMapText(mapToText(data.settings.accountMap));
    setUsername(data.username);
    if (data.settings.logoSvg) {
      if (/^\/(uploads|api\/uploads)\//.test(data.settings.logoSvg)) setLogoMode("upload");
      else setLogoMode(/^https?:\/\//i.test(data.settings.logoSvg) ? "url" : "svg");
    } else setLogoMode("default");
  }, []);

  const loadAnalytics = useCallback(async (r: Range) => {
    const res = await fetch(`/api/IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP/analytics?range=${r}`, { cache: "no-store" });
    if (res.status === 401) { window.location.href = "/IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP/login"; return; }
    if (!res.ok) return;
    setAnalytics(await res.json());
  }, []);

  useEffect(() => {
    Promise.all([loadSettings(), loadAnalytics(range)]).finally(() => setLoading(false));
  }, [loadSettings, loadAnalytics, range]);

  const dirty = useMemo(() => JSON.stringify(settings) !== JSON.stringify(savedSettings) || !!newPassword, [settings, savedSettings, newPassword]);

  async function saveSettings() {
    setSaving(true);
    try {
      const payload = { ...settings, accountMap: textToMap(accountMapText), newPassword: newPassword || undefined };
      const res = await fetch("/api/IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể lưu cấu hình");
      setSettings(data.settings);
      setSavedSettings(data.settings);
      setAccountMapText(mapToText(data.settings.accountMap));
      setNewPassword("");
      showToast("Đã lưu cấu hình và áp dụng lên website.");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Lỗi khi lưu", false);
    } finally {
      setSaving(false);
    }
  }

  async function uploadLogo(file: File) {
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Tải ảnh thất bại");
      setSettings(s => ({ ...s, logoSvg: data.url, faviconUrl: data.url }));
      setLogoMode("upload");
      setLogoPreview("");
      showToast("Đã tải ảnh lên. Nhấn «Lưu thay đổi» để áp dụng.");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Tải ảnh thất bại", false);
    } finally {
      setUploading(false);
    }
  }

  async function resetVisitors() {
    if (!confirm("Xóa toàn bộ dữ liệu lượt truy cập? Hành động này không thể hoàn tác.")) return;
    const res = await fetch("/api/IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP/analytics", { method: "DELETE" });
    if (res.ok) { showToast("Đã xóa lịch sử truy cập."); loadAnalytics(range); }
  }

  async function logout() {
    await fetch("/api/IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP/logout", { method: "POST" });
    window.location.href = "/IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP/login";
  }

  const updateSeo = (key: keyof SeoSettings, value: string) =>
    setSettings(s => ({ ...s, seo: { ...s.seo, [key]: value } }));

  const half = analytics ? Math.ceil(analytics.chart.length / 2) : 0;
  const prevVisitors = analytics ? analytics.chart.slice(0, half).reduce((a, b) => a + b.visitors, 0) : 0;
  const currVisitors = analytics ? analytics.chart.slice(half).reduce((a, b) => a + b.visitors, 0) : 0;
  const prevViews = analytics ? analytics.chart.slice(0, half).reduce((a, b) => a + b.views, 0) : 0;
  const currViews = analytics ? analytics.chart.slice(half).reduce((a, b) => a + b.views, 0) : 0;

  return (
    <div className="adm-shell">
      <aside className="adm-sidebar">
        <div className="adm-sidebar__brand">
          <span className="adm-sidebar__mark">G</span>
          <span>GENKEY <small>CMS</small></span>
        </div>
        <nav className="adm-nav">
          <div className="adm-nav__group">Tổng quan</div>
          <button className={section === "overview" ? "is-active" : ""} onClick={() => setSection("overview")}>
            <span className="adm-ico">▤</span> Lượt truy cập
          </button>
          <button className={section === "analytics" ? "is-active" : ""} onClick={() => setSection("analytics")}>
            <span className="adm-ico">◔</span> Thống kê chi tiết
          </button>
          <button className={section === "visitors" ? "is-active" : ""} onClick={() => setSection("visitors")}>
            <span className="adm-ico">☰</span> Lịch sử truy cập
          </button>
          <div className="adm-nav__group">Cấu hình website</div>
          <button className={section === "branding" ? "is-active" : ""} onClick={() => setSection("branding")}>
            <span className="adm-ico">◈</span> Logo &amp; Tên website
          </button>
          <button className={section === "seo" ? "is-active" : ""} onClick={() => setSection("seo")}>
            <span className="adm-ico">⌕</span> Quản lý SEO
          </button>
          <div className="adm-nav__group">Khác</div>
          <a href="/" target="_blank" rel="noreferrer"><span className="adm-ico">↗</span> Xem website</a>
        </nav>
        <div className="adm-sidebar__user">
          <div className="adm-sidebar__avatar">A</div>
          <div><strong>{username}</strong><small>Quản trị viên</small></div>
          <button className="adm-icon-btn" title="Đăng xuất" onClick={logout}>↪</button>
        </div>
      </aside>

      <div className="adm-body">
        <header className="adm-topbar">
          <div className="adm-crumb">Gen 1 / <strong>{section === "overview" ? "Lượt Truy Cập" : section === "branding" ? "Logo & Tên Website" : section === "seo" ? "Cấu Hình SEO" : section === "analytics" ? "Thống Kê Chi Tiết" : "Lịch Sử Truy Cập"}</strong></div>
          <div className="adm-topbar__actions">
            <a href="/" target="_blank" rel="noreferrer" className="adm-link">Xem site ↗</a>
            <button className="adm-btn adm-btn--ghost" onClick={logout}>Đăng xuất</button>
          </div>
        </header>

        <main className="adm-main">
          {(section === "overview" || section === "analytics") && analytics && (
            <>
              <div className="adm-page-head">
                <div>
                  <h1>{section === "overview" ? "Lượt Truy Cập" : "Thống Kê Chi Tiết"}</h1>
                  <p>Xem số liệu hoạt động của website {settings.siteName} theo thời gian thực.</p>
                </div>
                <div className="adm-range">
                  {(["today", "7days", "30days", "90days"] as Range[]).map(r => (
                    <button key={r} className={range === r ? "is-active" : ""} onClick={() => setRange(r)}>
                      {r === "today" ? "Hôm nay" : r === "7days" ? "7 ngày" : r === "30days" ? "30 ngày" : "90 ngày"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="adm-stats">
                <div className="adm-stat">
                  <span className="adm-stat__label">Tổng lượt xem</span>
                  <strong>{analytics.totalViews.toLocaleString("vi-VN")}</strong>
                  <small className="adm-stat__delta">{pct(currViews, prevViews)} so với kỳ trước</small>
                </div>
                <div className="adm-stat">
                  <span className="adm-stat__label">Khách truy cập</span>
                  <strong>{analytics.totalUnique.toLocaleString("vi-VN")}</strong>
                  <small className="adm-stat__delta">{pct(currVisitors, prevVisitors)} so với kỳ trước</small>
                </div>
                <div className="adm-stat">
                  <span className="adm-stat__label">Lượt xem thật</span>
                  <strong>{analytics.totalReal.toLocaleString("vi-VN")}</strong>
                  <small className="adm-stat__delta">Không tính bot / crawler</small>
                </div>
                <div className="adm-stat">
                  <span className="adm-stat__label">Bot / Crawler</span>
                  <strong>{analytics.bots.toLocaleString("vi-VN")}</strong>
                  <small className="adm-stat__delta">Tự động lọc</small>
                </div>
              </div>

              <div className="adm-card">
                <div className="adm-card__head">
                  <div><h2>Lượt xem &amp; khách truy cập theo ngày</h2><p>Biểu diễn số lượt xem và khách truy cập duy nhất mỗi ngày</p></div>
                </div>
                <Chart data={analytics.chart} />
              </div>

              {section === "overview" ? (
                <div className="adm-grid-2">
                  <div className="adm-card">
                    <div className="adm-card__head"><h2>Trình duyệt</h2></div>
                    <BarList items={analytics.browsers} total={analytics.totalViews} color="#f43f5e" />
                  </div>
                  <div className="adm-card">
                    <div className="adm-card__head"><h2>Thiết bị</h2></div>
                    <BarList items={analytics.devices} total={analytics.totalViews} color="#ec4899" />
                  </div>
                  <div className="adm-card">
                    <div className="adm-card__head"><h2>Quốc gia</h2></div>
                    <BarList items={analytics.countries} total={analytics.totalViews} color="#3b82f6" />
                  </div>
                  <div className="adm-card">
                    <div className="adm-card__head"><h2>Nguồn truy cập</h2></div>
                    <BarList items={analytics.referrers} total={analytics.totalViews} color="#22c55e" />
                  </div>
                </div>
              ) : (
                <div className="adm-grid-2">
                  <div className="adm-card">
                    <div className="adm-card__head"><h2>Trang được xem nhiều</h2></div>
                    <BarList items={analytics.paths} total={analytics.totalViews} color="#3b82f6" />
                  </div>
                  <div className="adm-card">
                    <div className="adm-card__head"><h2>Quốc gia truy cập</h2></div>
                    <BarList items={analytics.countries} total={analytics.totalViews} color="#f59e0b" />
                  </div>
                  <div className="adm-card">
                    <div className="adm-card__head"><h2>Trình duyệt</h2></div>
                    <BarList items={analytics.browsers} total={analytics.totalViews} color="#f43f5e" />
                  </div>
                  <div className="adm-card">
                    <div className="adm-card__head"><h2>Thiết bị</h2></div>
                    <BarList items={analytics.devices} total={analytics.totalViews} color="#ec4899" />
                  </div>
                </div>
              )}
            </>
          )}

          {section === "visitors" && analytics && (
            <>
              <div className="adm-page-head">
                <div><h1>Lịch Sử Truy Cập</h1><p>40 lượt truy cập gần nhất của website.</p></div>
                <button className="adm-btn adm-btn--danger" onClick={resetVisitors}>Xóa dữ liệu</button>
              </div>
              <div className="adm-card adm-card--flush">
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead><tr><th>Thời gian</th><th>Trang</th><th>Thiết bị</th><th>Trình duyệt</th><th>Quốc gia</th><th>Nguồn</th><th>Loại</th></tr></thead>
                    <tbody>
                      {analytics.recent.length === 0 ? (
                        <tr><td colSpan={7} className="adm-empty">Chưa có lượt truy cập nào được ghi nhận.</td></tr>
                      ) : analytics.recent.map(e => (
                        <tr key={e.id}>
                          <td>{formatTime(e.time)}</td>
                          <td><code>{e.path}</code></td>
                          <td>{e.device}</td>
                          <td>{e.browser}</td>
                          <td>{e.country}</td>
                          <td className="adm-td-muted">{e.referrer ? e.referrer.slice(0, 48) : "Trực tiếp"}</td>
                          <td>{e.isBot ? <span className="adm-tag adm-tag--warn">Bot</span> : <span className="adm-tag">Thật</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {(section === "branding" || section === "seo") && (
            <>
              <div className="adm-page-head">
                <div>
                  <h1>{section === "branding" ? "Cấu Hình Logo & Tên Website" : "Cấu Hình SEO"}</h1>
                  <p>{section === "branding" ? "Thay đổi nhận diện hiển thị trên thanh tiêu đề và thẻ mã xác thực." : "Quản lý tiêu đề, mô tả, từ khóa và thẻ OpenGraph cho công cụ tìm kiếm."}</p>
                </div>
                <button className="adm-btn adm-btn--primary" onClick={saveSettings} disabled={saving || !dirty}>
                  {saving ? "Đang lưu..." : dirty ? "Lưu thay đổi" : "Đã lưu"}
                </button>
              </div>

              {section === "branding" ? (
                <>
                  <div className="adm-card">
                    <div className="adm-card__head"><h2>Thông tin thương hiệu</h2><p>Cấu hình tên hiển thị và tên lưu khi quét mã QR vào ứng dụng xác thực</p></div>
                    <div className="adm-form">
                      <div className="adm-field">
                        <label>Tên website <span className="adm-req">Bắt buộc</span></label>
                        <input value={settings.siteName} onChange={e => setSettings(s => ({ ...s, siteName: e.target.value }))} placeholder="Genkey" />
                        <small>Hiển thị ở thanh trên cùng và tiêu đề SEO.</small>
                      </div>
                      <div className="adm-field">
                        <label>Tên tài khoản khi quét QR (Issuer)</label>
                        <input value={settings.qrIssuer} onChange={e => setSettings(s => ({ ...s, qrIssuer: e.target.value }))} placeholder="Gen2fa.com" />
                        <small>Đây là tên sẽ hiện trong Google Authenticator / Authy sau khi quét QR. Mặc định: Gen2fa.com.</small>
                      </div>
                      <div className="adm-field">
                        <label>Ánh xạ Key → Tài khoản Gmail</label>
                        <textarea
                          rows={5}
                          value={accountMapText}
                          onChange={e => setAccountMapText(e.target.value)}
                          placeholder={"AAJCTIWKJIBMOOS4U67Y3IRN2YH54BV7=dragonoverson@gmail.com\nJBSWY3DPEHPK3PXP=khachkhac@gmail.com"}
                        />
                        <small>Mỗi dòng là «Key Base32 = Gmail» của đúng tài khoản được add 2FA. Mỗi Key có một Gmail riêng; website tự nhận diện từ Key khi nhập. Có thể dán trực tiếp URI otpauth:// hoặc «gmail:Key» vào ô Nhập Key.</small>
                      </div>
                      <div className="adm-field">
                        <label>Chữ hiển thị cạnh Logo</label>
                        <input value={settings.logoText} onChange={e => setSettings(s => ({ ...s, logoText: e.target.value }))} placeholder="Genkey" />
                      </div>
                      <div className="adm-field">
                        <label>Màu nhấn chính</label>
                        <div className="adm-color">
                          <input type="color" value={settings.primaryColor} onChange={e => setSettings(s => ({ ...s, primaryColor: e.target.value }))} />
                          <input value={settings.primaryColor} onChange={e => setSettings(s => ({ ...s, primaryColor: e.target.value }))} />
                        </div>
                      </div>
                      <div className="adm-field">
                        <label>Favicon URL</label>
                        <input value={settings.faviconUrl} onChange={e => setSettings(s => ({ ...s, faviconUrl: e.target.value }))} placeholder="https://example.com/favicon.ico" />
                      </div>
                    </div>
                  </div>

                  <div className="adm-card">
                    <div className="adm-card__head"><h2>Logo website</h2><p>Tải ảnh từ máy lên (dùng cho cả logo và biểu tượng trình duyệt), dán SVG hoặc nhập URL</p></div>
                    <div className="adm-tabs">
                      {(["default", "upload", "svg", "url"] as const).map(m => (
                        <button key={m} className={logoMode === m ? "is-active" : ""} onClick={() => {
                          setLogoMode(m);
                          if (m === "default") setSettings(s => ({ ...s, logoSvg: "", faviconUrl: "" }));
                          else if (m === "svg" && !s_isSvg(settings.logoSvg)) setSettings(s => ({ ...s, logoSvg: "" }));
                          else if (m === "url" && !/^https?:\/\//i.test(settings.logoSvg)) setSettings(s => ({ ...s, logoSvg: "" }));
                        }}>{m === "default" ? "Mặc định" : m === "upload" ? "Tải ảnh lên" : m === "svg" ? "Dán mã SVG" : "URL hình ảnh"}</button>
                      ))}
                    </div>
                    {logoMode === "upload" && (
                      <div className="adm-field">
                        <label>Chọn ảnh logo từ máy</label>
                        <label className="adm-upload" htmlFor="adm-logo-file">
                          <input
                            id="adm-logo-file"
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/x-icon,.ico"
                            disabled={uploading}
                            onChange={e => {
                              const f = e.target.files?.[0];
                              if (f) uploadLogo(f);
                              e.target.value = "";
                            }}
                          />
                          <span>{uploading ? "Đang tải lên..." : "⬆ Chọn ảnh (PNG, JPG, WebP, SVG, ICO — tối đa 3MB)"}</span>
                        </label>
                        <small>Ảnh tải lên sẽ được dùng tự động cho logo góc trái và favicon trên tab trình duyệt.</small>
                      </div>
                    )}
                    {logoMode === "svg" && (
                      <div className="adm-field">
                        <label>Mã SVG</label>
                        <textarea rows={6} value={s_isSvg(settings.logoSvg) ? settings.logoSvg : ""} onChange={e => setSettings(s => ({ ...s, logoSvg: e.target.value }))} placeholder='<svg viewBox="0 0 64 64">...</svg>' />
                      </div>
                    )}
                    {logoMode === "url" && (
                      <div className="adm-field">
                        <label>URL Logo (https://...)</label>
                        <input value={/^https?:\/\//i.test(settings.logoSvg) ? settings.logoSvg : ""} onChange={e => setSettings(s => ({ ...s, logoSvg: e.target.value }))} placeholder="https://example.com/logo.png" />
                      </div>
                    )}
                    <div className="adm-logo-preview">
                      <span className="adm-logo-preview__label">Xem trước</span>
                      <div className="adm-logo-preview__box">
                        {settings.logoSvg ? (
                          s_isSvg(settings.logoSvg)
                            ? <div dangerouslySetInnerHTML={{ __html: settings.logoSvg }} />
                            : <img src={settings.logoSvg} alt="logo" onError={() => setLogoPreview("Ảnh không tải được")} />
                        ) : (
                          <div className="adm-logo-preview__default" aria-hidden="true">
                            <svg viewBox="0 0 24 24" fill="none">
                              <rect x="3.5" y="3.5" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="2" />
                              <rect x="13.5" y="3.5" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="2" />
                              <rect x="3.5" y="13.5" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="2" />
                              <path d="M14 14h3v3h-3zM18.5 18.5H21V21h-2.5zM14 19h2v2h-2zM19 14h2v2h-2z" fill="currentColor" />
                            </svg>
                          </div>
                        )}
                        <strong>{settings.logoText || settings.siteName || "Genkey"}</strong>
                      </div>
                      {logoPreview ? <small className="adm-warn">{logoPreview}</small> : null}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="adm-card">
                    <div className="adm-card__head"><h2>Thông tin Meta SEO</h2><p>Hiển thị trên Google, Facebook và khi chia sẻ liên kết</p></div>
                    <div className="adm-form">
                      <div className="adm-field"><label>Tiêu đề SEO (Meta Title)</label><input value={settings.seo.metaTitle} onChange={e => updateSeo("metaTitle", e.target.value)} placeholder="Genkey — Mã xác thực 2FA & QR otpauth" /><small>Khuyến nghị dưới 60 ký tự · hiện có {settings.seo.metaTitle.length}</small></div>
                      <div className="adm-field"><label>Mô tả (Meta Description)</label><textarea rows={3} value={settings.seo.metaDescription} onChange={e => updateSeo("metaDescription", e.target.value)} placeholder="Mô tả ngắn về website..." /><small>Khuyến nghị 120–160 ký tự · hiện có {settings.seo.metaDescription.length}</small></div>
                      <div className="adm-field"><label>Từ khóa (Keywords)</label><input value={settings.seo.keywords} onChange={e => updateSeo("keywords", e.target.value)} placeholder="2FA, TOTP, otpauth, QR code" /><small>Phân cách bằng dấu phẩy</small></div>
                      <div className="adm-field"><label>Canonical URL</label><input value={settings.seo.canonicalUrl} onChange={e => updateSeo("canonicalUrl", e.target.value)} placeholder="https://genkey.example.com/" /></div>
                      <div className="adm-field"><label>Robots meta</label><input value={settings.seo.robots} onChange={e => updateSeo("robots", e.target.value)} placeholder="index, follow" /></div>
                    </div>
                  </div>
                  <div className="adm-card">
                    <div className="adm-card__head"><h2>OpenGraph &amp; Xác thực</h2><p>Tối ưu khi chia sẻ mạng xã hội và Google Search Console</p></div>
                    <div className="adm-form">
                      <div className="adm-field"><label>OG Title</label><input value={settings.seo.ogTitle} onChange={e => updateSeo("ogTitle", e.target.value)} /></div>
                      <div className="adm-field"><label>OG Description</label><textarea rows={2} value={settings.seo.ogDescription} onChange={e => updateSeo("ogDescription", e.target.value)} /></div>
                      <div className="adm-field"><label>Google Site Verification</label><input value={settings.seo.googleSiteVerification} onChange={e => updateSeo("googleSiteVerification", e.target.value)} placeholder="Mã thẻ xác thực" /></div>
                    </div>
                  </div>
                </>
              )}

              <div className="adm-card">
                <div className="adm-card__head"><h2>Bảo mật tài khoản Admin</h2><p>Đổi mật khẩu đăng nhập CMS</p></div>
                <div className="adm-form adm-form--inline">
                  <div className="adm-field"><label>Tên đăng nhập</label><input value={username} disabled /></div>
                  <div className="adm-field"><label>Mật khẩu mới (để trống nếu không đổi)</label><input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Tối thiểu 6 ký tự" autoComplete="new-password" /></div>
                </div>
                <div className="adm-card__footer"><button className="adm-btn adm-btn--primary" onClick={saveSettings} disabled={saving || !dirty}>{saving ? "Đang lưu..." : "Lưu cấu hình"}</button></div>
              </div>
            </>
          )}

          {loading && <div className="adm-loading">Đang tải dữ liệu...</div>}
        </main>
      </div>

      {toast && <div className={`adm-toast${toast.ok ? "" : " is-error"}`}>{toast.text}</div>}
    </div>
  );
}

function s_isSvg(v: string) { return /^<svg[\s>]/i.test(v.trim()) || /^data:image\/svg\+xml/i.test(v.trim()); }

function Chart({ data }: { data: { date: string; visitors: number; views: number }[] }) {
  const W = 1000, H = 260, padL = 42, padR = 16, padT = 18, padB = 30;
  const max = Math.max(4, ...data.flatMap(d => [d.visitors, d.views]));
  const stepY = Math.ceil(max / 4);
  const top = stepY * 4;
  const x = (i: number) => padL + (i / Math.max(1, data.length - 1)) * (W - padL - padR);
  const y = (v: number) => padT + (1 - v / top) * (H - padT - padB);
  const path = (key: "visitors" | "views") => data.map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`).join(" ");
  const ticks = [0, stepY, stepY * 2, stepY * 3, top];
  const labelEvery = Math.max(1, Math.ceil(data.length / 7));
  return (
    <div className="adm-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Biểu đồ lượt truy cập">
        {ticks.map(t => <g key={t}><line x1={padL} y1={y(t)} x2={W - padR} y2={y(t)} stroke="#2a2d34" strokeWidth="1" /><text x={padL - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#7d838f">{t}</text></g>)}
        <path d={path("views")} fill="none" stroke="#f97316" strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
        <path d={path("visitors")} fill="none" stroke="#3b82f6" strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
        {data.map((d, i) => i % labelEvery === 0 || i === data.length - 1
          ? <text key={d.date} x={x(i)} y={H - 7} textAnchor="middle" fontSize="11" fill="#7d838f">{formatDay(d.date)}</text>
          : null)}
      </svg>
      <div className="adm-chart__legend"><span><i style={{ background: "#3b82f6" }} /> Khách truy cập</span><span><i style={{ background: "#f97316" }} /> Lượt xem</span></div>
    </div>
  );
}

function BarList({ items, total, color }: { items: { name: string; value: number }[]; total: number; color: string }) {
  if (!items.length) return <div className="adm-empty-box">Chưa có dữ liệu trong kỳ này</div>;
  return (
    <div className="adm-bars">
      {items.map(item => {
        const p = total ? Math.round((item.value / total) * 100) : 0;
        return (
          <div className="adm-bar" key={item.name}>
            <div className="adm-bar__row"><span>{item.name}</span><strong>{item.value} ({p}%)</strong></div>
            <div className="adm-bar__track"><div style={{ width: `${Math.max(2, p)}%`, background: color }} /></div>
          </div>
        );
      })}
    </div>
  );
}
