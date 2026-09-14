import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/shared/Toaster";
import { appBaseUrl } from "@/lib/app-url";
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

const DESCRIPTION =
  "Roarington's internal editorial workspace — translate stories, build the newsletter, generate social posts and publish to Contentful.";

export const metadata: Metadata = {
  // Absolute base for the social-card and icon URLs. Without it Next emits
  // relative paths, which Slack and LinkedIn cannot resolve when unfurling.
  metadataBase: new URL(appBaseUrl()),
  title: {
    default: "Roarington Editorial",
    template: "%s · Roarington Editorial",
  },
  description: DESCRIPTION,
  applicationName: "Roarington Editorial",
  openGraph: {
    type: "website",
    siteName: "Roarington Editorial",
    title: "Roarington Editorial",
    description: DESCRIPTION,
    locale: "en_GB",
  },
  twitter: {
    card: "summary_large_image",
    title: "Roarington Editorial",
    description: DESCRIPTION,
  },
  // This is a staff tool behind a login: link previews should be rich, but the
  // pages themselves have no business in a search index. The public preview and
  // share routes are token- or id-addressed and reinforce this in their own
  // metadata.
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false },
  },
  formatDetection: { telephone: false, address: false, email: false },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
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
