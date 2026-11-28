import type { Metadata, Viewport } from "next";
import { Geist, JetBrains_Mono, Maname } from "next/font/google";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

// The Kagu Software fonts (Kagu-website src/lib/siteFonts.ts): Maname for
// titles, Geist for everything you read, JetBrains Mono for small labels,
// ids, timecodes and the ASCII art.
const maname = Maname({ subsets: ["latin", "latin-ext"], weight: "400", variable: "--font-maname", display: "swap" });
const geist = Geist({ subsets: ["latin", "latin-ext"], variable: "--font-geist", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "700"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Kagu Video", template: "%s · Kagu Video" },
  description: "One sentence in, a finished story video out.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0a0a0a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${maname.variable} ${geist.variable} ${jetbrains.variable}`}>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-full focus:bg-text focus:px-4 focus:py-2 focus:text-sm focus:text-room">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main">{children}</main>
      </body>
    </html>
  );
}
