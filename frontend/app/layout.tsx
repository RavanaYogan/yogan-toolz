import type { Metadata, Viewport } from "next";
import { Caveat, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./theme.css";

import Header from "@/components/Header";
import SiteFooter from "@/components/SiteFooter";
import StrayDropGuard from "@/components/StrayDropGuard";
import { AuthProvider } from "@/lib/auth";
import { brandFont } from "@/lib/brand-font";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { siteFont } from "@/lib/site-font";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import { PUBLIC_TOOLS } from "@/lib/tools";

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const caveat = Caveat({
  variable: "--font-caveat",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const DEFAULT_TITLE = "Free PDF Tools Online: Compress, Merge, Edit";
const DEFAULT_DESCRIPTION =
  `${PUBLIC_TOOLS.length} free online tools to compress, merge, split, edit, convert, protect and unlock PDFs, plus image, video and audio tools. No watermark, no ads, private by design.`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${DEFAULT_TITLE} | ${SITE_NAME}`, template: `%s | ${SITE_NAME}` },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "yogan toolz",
    "yogan-toolz",
    "yogan tools",
    "pdf tools",
    "compress pdf",
    "merge pdf",
    "edit pdf",
    "split pdf",
    "pdf to jpg",
    "jpg to pdf",
    "free pdf editor online",
    "ilovepdf alternative",
    "smallpdf alternative",
  ],
  authors: [{ name: "Ravana Yogan", url: "https://github.com/RavanaYogan" }],
  creator: "Ravana Yogan",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    url: "/",
    locale: "en_US",
  },
  twitter: { card: "summary_large_image", title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } },
  // iPhone: the name under the home-screen icon, and no phone links on file sizes such as "4032 x 3024".
  appleWebApp: { title: SITE_NAME },
  formatDetection: { telephone: false },
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : undefined,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#c62828" },
    { media: "(prefers-color-scheme: dark)", color: "#161618" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      // Next needs this marker to suppress smooth scrolling during route
      // transitions; without it every navigation animates the scroll reset.
      data-scroll-behavior="smooth"
      className={`${siteFont.variable} ${brandFont.variable} ${geistMono.variable} ${caveat.variable} h-full antialiased`}
      // The boot script sets the theme class before React hydrates.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {/* One shared wobble for every hand-drawn outline and icon (see globals.css). */}
        <svg aria-hidden width="0" height="0" className="absolute">
          <filter id="sketchy" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2" seed="7" />
            <feDisplacementMap in="SourceGraphic" scale="2.2" />
          </filter>
          <filter id="sketchy-fine" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="1" seed="3" />
            <feDisplacementMap in="SourceGraphic" scale="1.6" />
          </filter>
        </svg>
        <AuthProvider>
          <Header />
          <StrayDropGuard />
          {children}
        </AuthProvider>
        <SiteFooter />
      </body>
    </html>
  );
}
