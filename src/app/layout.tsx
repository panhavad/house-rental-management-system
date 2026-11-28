import type { Metadata, Viewport } from "next";
import "./globals.css";
import NextTopLoader from "nextjs-toploader";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { VersionWatcher } from "@/components/VersionWatcher";
import { LanguageProvider } from "@/components/LanguageProvider";
import { getActiveLanguage } from "@/lib/language";
import { THEME_INIT_SCRIPT } from "@/components/theme/theme-script";
import { getReleaseId } from "@/lib/release";

export const metadata: Metadata = {
  title: "RentalHRM",
  description: "Rental house management: apartments, rooms, contracts, utilities and payments.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    title: "RentalHRM",
    statusBarStyle: "black-translucent",
    capable: true,
  },
  icons: {
    icon: [{ url: "/favicon-32.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0f172a",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { locale, translations } = await getActiveLanguage();

  return (
    // The theme script toggles `dark` on <html> before hydration.
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-slate-50 text-slate-900 antialiased">
        {/* Subtle top-of-page progress bar for page navigations — gives feedback without a
            blocking spinner or layout shift, matching the site's slate color scheme. */}
        <NextTopLoader color="#64748b" height={2.5} showSpinner={false} shadow={false} />
        <LanguageProvider locale={locale} translations={translations}>
          {children}
        </LanguageProvider>
        <ServiceWorkerRegister />
        <VersionWatcher release={getReleaseId()} />
      </body>
    </html>
  );
}
