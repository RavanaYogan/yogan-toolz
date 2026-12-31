import type { Metadata, Viewport } from "next";
import { Caveat, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

import Link from "next/link";

import Header from "@/components/Header";
import { AuthProvider } from "@/lib/auth";
import { DOWNLOADS_ENABLED, HOSTED, RETENTION_MINUTES, SITE_NAME, SITE_URL } from "@/lib/site";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import { PUBLIC_TOOLS } from "@/lib/tools";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const caveat = Caveat({
  variable: "--font-caveat",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const DEFAULT_TITLE = "Free PDF Tools Online: Compress, Merge, Edit and Convert PDF";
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
      className={`${geistSans.variable} ${geistMono.variable} ${caveat.variable} h-full antialiased`}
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
          {children}
        </AuthProvider>
        <footer className="mx-auto mt-auto w-full max-w-7xl px-6 pb-10 pt-20 text-center text-xs text-faint">
          {HOSTED ? (
            <p>
              Free forever. Files are private to your account and deleted after{" "}
              {RETENTION_MINUTES} minutes. No ads, no tracking.
            </p>
          ) : (
            <p>
              Your files never leave this machine. No accounts, no telemetry. Only
              the tools that take a link reach the internet.
            </p>
          )}
          <nav className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2">
            <Link href="/pdf" className="hover:text-foreground">PDF tools</Link>
            <Link href="/images" className="hover:text-foreground">Image tools</Link>
            <Link href="/videos" className="hover:text-foreground">Video tools</Link>
            <Link href="/audio" className="hover:text-foreground">Audio tools</Link>
            {DOWNLOADS_ENABLED && <Link href="/social" className="hover:text-foreground">Social tools</Link>}
            {HOSTED && <Link href="/privacy" className="hover:text-foreground">Privacy</Link>}
            {HOSTED && <Link href="/terms" className="hover:text-foreground">Terms</Link>}
            <a href="https://github.com/RavanaYogan/yogan-toolz" className="hover:text-foreground">
              Open source on GitHub
            </a>
          </nav>
          <p className="mt-3">
            Built on{" "}
            <a href="https://github.com/RavanaYogan/yogan-toolz" className="font-medium text-accent hover:underline">
              YOGAN-Toolz
            </a>{" "}
            (Yogan Tools) by{" "}
            <a href="https://github.com/RavanaYogan" className="hover:text-foreground hover:underline">
              Ravana Yogan
            </a>
            , MIT License.
          </p>
        </footer>
      </body>
    </html>
  );
}
