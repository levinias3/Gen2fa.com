import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Genkey — Mã xác thực 2FA",
  description: "Sinh mã xác thực TOTP chuẩn RFC 6238 và QR otpauth:// cho thiết bị của bạn.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
