import type { Metadata, Viewport } from "next";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n/context";
import { BubbleCanvas } from "@/components/BubbleCanvas";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { PwaRegister } from "@/components/PwaRegister";
import { SyncProvider } from "@/components/SyncProvider";
import { getAppUrl } from "@/lib/env";

const APP_TITLE = "BubbleTyping 2.0 — Modern Typing & Bubble-Pop Arcade";
const APP_DESCRIPTION =
  "Offline-first typing speed trainer with code & weak-key practice, WPM analytics, and bubble-pop arcade.";

export const metadata: Metadata = {
  metadataBase: getAppUrl(),
  title: APP_TITLE,
  description: APP_DESCRIPTION,
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    siteName: "BubbleTyping",
    title: APP_TITLE,
    description: APP_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: APP_TITLE,
    description: APP_DESCRIPTION,
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#007FFF",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("bt_theme");var v=["bubble-pastel","deep-ocean","sunset-bubbles","minimal-light","high-contrast"];document.documentElement.setAttribute("data-theme",v.indexOf(t)!==-1?t:"bubble-pastel");}catch(e){document.documentElement.setAttribute("data-theme","bubble-pastel");}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <I18nProvider>
          <BubbleCanvas />
          <PwaRegister />
          <SyncProvider />
          <div className="relative z-10 flex min-h-screen flex-col">
            <Navbar />
            <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
              {children}
            </main>
            <Footer />
          </div>
        </I18nProvider>
      </body>
    </html>
  );
}
