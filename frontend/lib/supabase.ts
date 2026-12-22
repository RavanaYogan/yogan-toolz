import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

import { HOSTED } from "@/lib/site";

/** The browser's Supabase client, or null when self-hosted without login. */
export const supabase: SupabaseClient | null = HOSTED
  ? createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL as string,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY as string,
      {
        auth: {
          flowType: "pkce",
          persistSession: true,
          autoRefreshToken: true,
          // Invite emails arrive as implicit-flow hashes; /auth/confirm takes those itself.
          detectSessionInUrl: () => false,
        },
      },
    )
  : null;

/**
 * A fresh access token for the API, refreshed by supabase-js when close to expiry.
 * `minimumSeconds` renews it sooner, for a request that runs that long.
 */
export async function getAccessToken(minimumSeconds = 0): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (session && (session.expires_at ?? 0) - Date.now() / 1000 < minimumSeconds) {
    const { data: renewed } = await supabase.auth.refreshSession();
    if (renewed.session) return renewed.session.access_token;
  }
  return session?.access_token ?? null;
}

/** Where a sign-in should land afterwards: only same-site paths, never an open redirect. */
export function safeNextPath(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}
