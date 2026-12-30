import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { brand } from "@/config/brand";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { NoticeStoreApp } from "@/lib/store-app";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(brand.url),
  title: { default: brand.name, template: `%s · ${brand.name}` },
  description: brand.description,
  applicationName: brand.name,
  appleWebApp: { capable: true, title: brand.name, statusBarStyle: "black-translucent" },
  openGraph: { title: brand.name, description: brand.description, siteName: brand.name, type: "website" },
  twitter: { card: "summary_large_image", title: brand.name, description: brand.description },
  alternates: { canonical: "./" },
  // Set this to the code Google Search Console gives you, to prove the site is yours.
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION || undefined },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#08090f",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="en" data-theme={theme} data-android-app={process.env.ANDROID_PACKAGE_NAME || undefined} suppressHydrationWarning>
      <body>
        {children}
        <NoticeStoreApp />
      </body>
    </html>
  );
}
