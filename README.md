# Genkey — 2FA Authenticator (Next.js)

Website tạo mã xác thực 2FA (TOTP theo RFC 6238) và mã QR `otpauth://` để quét bằng điện thoại.

- **Frontend**: Next.js 15 (App Router, React 19, TypeScript)
- **Backend**: Next.js Route Handlers (`/api/*`) dùng `otpauth` (TOTP/HMAC-SHA1) và `qrcode`
- **Giao diện**: tiếng Việt, sáng, đếm ngược 30 giây mượt bằng `requestAnimationFrame`

## Chạy locally

```bash
npm install
npm run dev
```

Mở http://localhost:3001 (dev) hoặc build production:

```bash
npm run build
npm run start
```

## API

| Route | Mô tả |
| --- | --- |
| `POST /api/codes` | Sinh mã TOTP thật theo thời gian máy chủ. Body: `{ "secret": "JBSWY3DPEHPK3PXP" }` hoặc `{ "keys": [...] }` |
| `POST /api/qr` | Tạo SVG QR chuẩn `otpauth://` từ đúng Key + tài khoản. Body: `{ "secret": "...", "issuer": "...", "account": "..." }` |
| `POST /api/verify` | Kiểm tra mã người dùng nhập (cho phép lệch ±1 chu kỳ). Body: `{ "secret": "...", "token": "123456" }` |

## Kiểm thử

```bash
npm test        # 6 vector RFC 6238 SHA-1
npm run typecheck
```

## Cấu trúc

- `src/app/page.tsx` — giao diện nhập Key, hiển thị mã, đếm ngược và QR
- `src/app/globals.css` — style
- `src/app/api/*` — backend API
- `src/lib/totp.ts` — engine TOTP + tạo QR
- `tests/totp.test.mjs` — test vector RFC 6238
- `prototype/` — bản mẫu HTML/CSS tĩnh ban đầu (để đối chiếu)

> Lưu ý: Key Base32 nhập tay chỉ dùng trong phiên hiện tại, không lưu tài khoản cố định. Không gửi mã lên dịch vụ bên thứ ba.
