import { readFileSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { publicSettings } from "@/src/lib/admin/store";
import "./globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { siteName, seo, faviconUrl } = await publicSettings();
  const metadata: Metadata = {
    title: seo.metaTitle || siteName,
    description: seo.metaDescription || undefined,
    keywords: seo.keywords ? seo.keywords.split(",").map(k => k.trim()).filter(Boolean) : undefined,
    alternates: seo.canonicalUrl ? { canonical: seo.canonicalUrl } : undefined,
    openGraph: {
      title: seo.ogTitle || seo.metaTitle || siteName,
      description: seo.ogDescription || seo.metaDescription || undefined,
      type: "website",
      siteName,
    },
    twitter: {
      card: "summary_large_image",
      title: seo.ogTitle || seo.metaTitle || siteName,
      description: seo.ogDescription || seo.metaDescription || undefined,
    },
    robots: seo.robots || "index, follow",
    verification: seo.googleSiteVerification ? { google: seo.googleSiteVerification } : undefined,
    icons: faviconUrl ? { icon: faviconUrl } : undefined,
  };
  return metadata;
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { siteName, primaryColor, faviconUrl, logoSvg } = await publicSettings();
  const activeFavicon = faviconUrl || (/^https?:\/\//.test(logoSvg) ? logoSvg : "");
  const fontCss = (() => {
    try { return readFileSync(path.join(process.cwd(), "src/app/fonts.css"), "utf8"); } catch { return ""; }
  })();
  const cssVars = `--brand:${primaryColor};`;
  return (
    <html lang="vi">
      <head>
        {fontCss ? <style dangerouslySetInnerHTML={{ __html: fontCss }} /> : null}
        <style dangerouslySetInnerHTML={{ __html: `:root{${cssVars}}` }} />
        {activeFavicon ? <link rel="icon" type="image/png" href={activeFavicon} /> : null}
      </head>
      <body data-site-name={siteName}>{children}</body>
    </html>
  );
}
