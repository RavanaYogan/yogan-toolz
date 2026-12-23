"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import type { EmailOtpType } from "@supabase/supabase-js";

import AuthCard from "@/components/AuthCard";
import { safeNextPath } from "@/lib/safeNextPath";
import { supabase } from "@/lib/supabase";

/** Where each emailed link lands once verified: invites and resets pick a password. */
const DESTINATIONS: Partial<Record<string, string>> = {
  invite: "/reset-password",
  recovery: "/reset-password",
};

/** Turns an emailed link into a session; resolves to its type, or throws why it failed. */
async function establishSession(query: URLSearchParams): Promise<string | null> {
  if (!supabase) throw new Error("Sign-in is not set up on this site.");
  const tokenHash = query.get("token_hash");
  const queryType = query.get("type");
  if (tokenHash && queryType) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: queryType as EmailOtpType,
    });
    if (error) throw error;
    return queryType;
  }
  // Supabase's default emails redirect with the session in the hash (implicit flow).
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const errorText = hash.get("error_description");
  if (errorText) throw new Error(errorText.replace(/\+/g, " ") + ".");
  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");
  if (!accessToken || !refreshToken) throw new Error("The link is incomplete.");
  const { error } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (error) throw error;
  window.history.replaceState(null, "", window.location.pathname);
  return hash.get("type");
}

/** Landing spot for links in Supabase emails: invites, password resets, confirmations. */
function Confirm() {
  const params = useSearchParams();
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    establishSession(params).then(
      (type) => router.replace(DESTINATIONS[type ?? ""] ?? safeNextPath(params.get("next"))),
      (error: Error) => setFailure(error.message),
    );
  }, [params, router]);

  if (failure) {
    return (
      <AuthCard title="This link did not work" subtitle={`${failure} Links work once and expire after a day.`}>
        <Link href="/login" className="btn-liquid block px-8 py-3 text-center font-semibold">
          Go to sign in
        </Link>
      </AuthCard>
    );
  }

  return <AuthCard title="Confirming your link..." subtitle="One moment.">{null}</AuthCard>;
}

export default function AuthConfirmPage() {
  return (
    <Suspense>
      <Confirm />
    </Suspense>
  );
}
