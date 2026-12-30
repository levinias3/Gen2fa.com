import LoginForm from "./login-form";
import "../admin.css";

export default function AdminLoginPage() {
  return (
    <div className="adm-login">
      <LoginForm />
      <div className="adm-login__card">
        <div className="adm-login__mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <rect x="3.5" y="3.5" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="2" />
            <rect x="13.5" y="3.5" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="2" />
            <rect x="3.5" y="13.5" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="2" />
            <path d="M14 14h3v3h-3zM18.5 18.5H21V21h-2.5zM14 19h2v2h-2zM19 14h2v2h-2z" fill="currentColor" />
          </svg>
        </div>
        <h1>Đăng nhập Admin</h1>
        <p>Quản lý logo, tên website, SEO và lượt truy cập Genkey.</p>
        <form id="adm-login-form" className="adm-login__form">
          <label htmlFor="adm-user">Tên đăng nhập</label>
          <input id="adm-user" name="username" autoComplete="username" defaultValue="admin" required />
          <label htmlFor="adm-pass">Mật khẩu</label>
          <input id="adm-pass" name="password" type="password" autoComplete="current-password" placeholder="Nhập mật khẩu" required />
          <p className="adm-login__error" id="adm-login-error" />
          <button type="submit" className="adm-btn adm-btn--primary">Đăng nhập</button>
        </form>
        <p className="adm-login__hint">Mặc định: <code>admin</code> / <code>Genkey@2026</code> — đổi mật khẩu trong mục Cài đặt.</p>
      </div>
    </div>
  );
}
