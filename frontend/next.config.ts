import type { NextConfig } from "next";

/** Where a page may load from and send to. Anything else is blocked by the browser. */
function contentSecurityPolicy(): string {
  const {
    NEXT_PUBLIC_API_BASE = "http://localhost:8000",
    NEXT_PUBLIC_DOWNLOAD_BASES = "",
    NEXT_PUBLIC_SUPABASE_URL = "",
  } = process.env;
  const origins = (addresses: string) =>
    addresses.split(",").flatMap((address) => (address.trim() ? [new URL(address.trim()).origin] : []));
  const api = origins(`${NEXT_PUBLIC_API_BASE},${NEXT_PUBLIC_DOWNLOAD_BASES}`);
  const instagram = ["https://*.cdninstagram.com", "https://*.fbcdn.net"];
  // The Pinterest relay and the storage for large uploads. The API names their addresses at run time.
  const cloudflare = ["https://*.workers.dev", "https://*.r2.cloudflarestorage.com"];
  const evaluation = process.env.NODE_ENV === "development" ? ["'unsafe-eval'"] : [];
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // Pages are prerendered, so their inline scripts cannot carry a nonce.
    "script-src": ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'", ...evaluation],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "blob:", "data:", ...api, ...instagram],
    "media-src": ["'self'", "blob:", ...api],
    "font-src": ["'self'", "data:"],
    "connect-src": [
      "'self'", "blob:", "data:", ...api, ...origins(NEXT_PUBLIC_SUPABASE_URL), ...instagram, ...cloudflare,
    ],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${[...new Set(sources)].join(" ")}`)
    .join("; ");
}

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image. Vercel builds its own
  // output (it sets VERCEL=1), and `next dev` ignores it.
  output: process.env.VERCEL ? undefined : "standalone",
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy() },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(), payment=()" },
        ],
      },
    ];
  },
  // Retired tools: send old links and search results to the PDF hub.
  async redirects() {
    return ["/pdf-to-pdfa"].map((source) => ({
      source,
      destination: "/pdf",
      permanent: true,
    })).concat({ source: "/youtube-download", destination: "/social", permanent: true });
  },
};

export default nextConfig;
