import type { Metadata } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/shared/Toaster";
import "./globals.css";

/*
 * Roarington's own typefaces, self-hosted. Both are variable fonts covering
 * 300-800, so a single file serves every weight the design system uses.
 * The Arial metric overrides mirror the main site's fallback declaration and
 * keep layout stable while the font loads.
 */
const seasonSans = localFont({
  src: "../public/fonts/season-sans.woff2",
  weight: "300 800",
  display: "swap",
  variable: "--font-sans",
  fallback: ["Arial", "sans-serif"],
  adjustFontFallback: false,
  declarations: [
    { prop: "ascent-override", value: "102.85%" },
    { prop: "descent-override", value: "26.79%" },
    { prop: "line-gap-override", value: "0%" },
  ],
});

const seasonSerif = localFont({
  src: "../public/fonts/season-serif.woff2",
  weight: "300 800",
  display: "swap",
  variable: "--font-display",
  fallback: ["Georgia", "serif"],
  adjustFontFallback: false,
  declarations: [
    { prop: "ascent-override", value: "102.04%" },
    { prop: "descent-override", value: "26.58%" },
    { prop: "line-gap-override", value: "0%" },
  ],
});

export const metadata: Metadata = {
  title: "Roarington · Newsletter",
  description: "Editorial workflow for Roarington's weekly automotive newsletter",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The app is locked to Roarington's `orange-black` theme. `dark` is static
    // rather than toggled, so `dark:` utilities still resolve but there is no
    // light theme and no theme provider.
    <html lang="en" className={`dark ${seasonSans.variable} ${seasonSerif.variable}`}>
      <body className="min-h-screen font-sans">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
