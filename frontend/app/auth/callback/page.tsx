"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

import AuthCard from "@/components/AuthCard";
import { useAuth } from "@/lib/auth";
import { safeNextPath } from "@/lib/safeNextPath";

/** Landing spot for OAuth and email-confirmation links. supabase-js exchanges the code on load. */
function Callback() {
  const params = useSearchParams();
  const router = useRouter();
  const { user, loading } = useAuth();
  const next = safeNextPath(params.get("next"));
  const failure = params.get("error_description") ?? params.get("error");

  useEffect(() => {
    if (user) router.replace(next);
  }, [user, next, router]);

  // supabase-js finishes the code exchange before it reports the first session,
  // so once loading ends without a user the link has failed.
  if (failure || (!loading && !user)) {
    return (
      <AuthCard title="Sign-in did not finish" subtitle={failure ?? "The link is invalid or has expired."}>
        <Link href="/login" className="btn-liquid block px-8 py-3 text-center font-semibold">
          Try again
        </Link>
      </AuthCard>
    );
  }

  return <AuthCard title="Signing you in..." subtitle="One moment.">{null}</AuthCard>;
}

export default function AuthCallbackPage() {
  return (
    <Suspense>
      <Callback />
    </Suspense>
  );
}
