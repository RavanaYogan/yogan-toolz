const BASE = "http://same-site.invalid";

/**
 * Where a sign-in should land afterwards: only a path on this site, never an open redirect.
 * Read the way a browser reads it, since `/\evil.com` and `/<tab>/evil.com` also leave the site.
 */
export function safeNextPath(next: string | null): string {
  if (!next?.startsWith("/")) return "/";
  try {
    const { origin, pathname, search, hash } = new URL(next, BASE);
    // `/.//evil.com` keeps the origin but shortens to `//evil.com`.
    return origin === BASE && !pathname.startsWith("//") ? pathname + search + hash : "/";
  } catch {
    return "/";
  }
}
