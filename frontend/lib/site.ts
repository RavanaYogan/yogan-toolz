/**
 * Deployment facts, read once from build-time env.
 *
 * Self-hosted (no Supabase keys): no login, files stay on the user's machine.
 * Hosted (keys set): sign-in required, files processed on our server.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const SITE_NAME = "YOGAN-Toolz";

/** Who made the site. The @id is the person's entry on the portfolio, so search engines see one and the same person. */
export const AUTHOR = {
  name: "Malan Amirtha Yogan",
  alias: "Ravana Yogan",
  url: "https://ravanayogan.github.io/",
  id: "https://ravanayogan.github.io/#person",
  github: "https://github.com/RavanaYogan",
};

export const HOSTED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);

/**
 * One flag covers every social downloader. NEXT_PUBLIC_ENABLE_YOUTUBE is still
 * read so existing deployments keep their setting.
 */
export const DOWNLOADS_ENABLED =
  (process.env.NEXT_PUBLIC_ENABLE_DOWNLOADS ?? process.env.NEXT_PUBLIC_ENABLE_YOUTUBE) !== "false";

/** Invite-only launch: no public sign-up, only invited emails can use the tools. */
export const INVITE_ONLY = HOSTED && process.env.NEXT_PUBLIC_INVITE_ONLY === "true";

/** Largest upload in MB. Must match YOGAN_MAX_UPLOAD_BYTES on the API. */
export const MAX_UPLOAD_MB = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB) || 100;

/**
 * Largest video in MB. Above MAX_UPLOAD_MB it goes to Cloudflare R2 in parts, so
 * set it only when the API has R2 (YOGAN_R2_*), to match YOGAN_LARGE_VIDEO_MAX_BYTES.
 */
export const MAX_VIDEO_MB = Math.max(
  MAX_UPLOAD_MB,
  Number(process.env.NEXT_PUBLIC_LARGE_VIDEO_MAX_MB) || 0,
);

/** Where invite requests and privacy questions go. */
export const CONTACT_EMAIL = "p.s.yogan2002@gmail.com";

/** Minutes an upload or result lives on the server before it is deleted. */
export const RETENTION_MINUTES = 15;
