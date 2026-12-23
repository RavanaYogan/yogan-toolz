"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Provider } from "@supabase/supabase-js";

import AuthCard, { AUTH_INPUT_CLASS } from "@/components/AuthCard";
import { useAuth } from "@/lib/auth";
import { safeNextPath } from "@/lib/safeNextPath";
import { CONTACT_EMAIL, HOSTED, INVITE_ONLY } from "@/lib/site";
import { supabase } from "@/lib/supabase";

type Mode = "signin" | "signup" | "forgot";

const MIN_PASSWORD_LENGTH = 8;

const TITLES: Record<Mode, { title: string; subtitle: string }> = {
  signin: { title: "Welcome back", subtitle: "Sign in to use every tool, free." },
  signup: { title: "Create your account", subtitle: "Free forever. Your files stay private to you." },
  forgot: { title: "Reset your password", subtitle: "We will email you a link to choose a new one." },
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.7 2.3 2.4 6.6 2.4 12s4.3 9.7 9.6 9.7c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden>
      <path d="M12 .5C5.7.5.5 5.7.5 12.1c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.4 11.4 0 0 1 6 0C17.3 4.7 18.3 5 18.3 5c.6 1.7.2 2.9.1 3.2.8.8 1.2 1.8 1.2 3.1 0 4.5-2.7 5.5-5.3 5.8.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6a11.6 11.6 0 0 0 7.9-10.9C23.5 5.7 18.3.5 12 .5z" />
    </svg>
  );
}

function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const next = safeNextPath(params.get("next"));

  const [mode, setMode] = useState<Mode>(
    params.get("mode") === "signup" && !INVITE_ONLY ? "signup" : "signin",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (user) router.replace(next);
  }, [user, next, router]);

  if (!HOSTED || !supabase) {
    return (
      <AuthCard title="No sign-in needed" subtitle="This copy runs on your own machine, so there are no accounts.">
        <Link href="/" className="btn-liquid block px-8 py-3 text-center font-semibold">
          Go to the tools
        </Link>
      </AuthCard>
    );
  }
  const auth = supabase.auth;

  function callbackUrl(): string {
    return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
  }

  function switchMode(target: Mode) {
    setMode(target);
    setError(null);
    setNotice(null);
  }

  async function withProvider(provider: Provider) {
    setBusy(true);
    setError(null);
    const { error: oauthError } = await auth.signInWithOAuth({
      provider,
      options: { redirectTo: callbackUrl() },
    });
    if (oauthError) {
      setError(oauthError.message);
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === "signup" && password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`);
      return;
    }

    setBusy(true);
    try {
      if (mode === "signin") {
        const { error: signInError } = await auth.signInWithPassword({ email, password });
        if (signInError) setError(signInError.message);
      } else if (mode === "signup") {
        const { data, error: signUpError } = await auth.signUp({
          email,
          password,
          options: { emailRedirectTo: callbackUrl() },
        });
        if (signUpError) setError(signUpError.message);
        else if (!data.session) setNotice("Check your inbox and confirm your email to finish signing up.");
      } else {
        const { error: resetError } = await auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (resetError) setError(resetError.message);
        else setNotice("If that email has an account, a reset link is on its way.");
      }
    } finally {
      setBusy(false);
    }
  }

  const { title } = TITLES[mode];
  const subtitle =
    mode === "signin" && INVITE_ONLY
      ? "Invite-only for now. Sign in with the email you were invited with."
      : TITLES[mode].subtitle;
  const submitLabel = mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link";

  return (
    <AuthCard title={title} subtitle={subtitle}>
      {mode !== "forgot" && (
        <>
          <div className="space-y-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => withProvider("google")}
              className="btn-ghost flex w-full items-center justify-center gap-2.5 px-4 py-3 text-sm font-medium"
            >
              <GoogleMark />
              Continue with Google
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => withProvider("github")}
              className="btn-ghost flex w-full items-center justify-center gap-2.5 px-4 py-3 text-sm font-medium"
            >
              <GitHubMark />
              Continue with GitHub
            </button>
          </div>
          <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-[0.14em] text-faint">
            <span className="h-px flex-1 bg-ink/10" />
            or with email
            <span className="h-px flex-1 bg-ink/10" />
          </div>
        </>
      )}

      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="mb-2 block text-sm font-medium">Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={AUTH_INPUT_CLASS}
          />
        </label>

        {mode !== "forgot" && (
          <label className="block">
            <span className="mb-2 flex items-center justify-between text-sm font-medium">
              Password
              {mode === "signin" && (
                <button type="button" onClick={() => switchMode("forgot")} className="text-xs font-normal text-muted hover:text-foreground">
                  Forgot password?
                </button>
              )}
            </span>
            <input
              type="password"
              required
              minLength={mode === "signup" ? MIN_PASSWORD_LENGTH : undefined}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={AUTH_INPUT_CLASS}
            />
          </label>
        )}

        {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
        {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}

        <button type="submit" disabled={busy} className="btn-liquid w-full px-8 py-3 font-semibold">
          {busy ? "Please wait..." : submitLabel}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        {mode === "signin" && INVITE_ONLY && (
          <>
            No invite yet?{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("YOGAN-Toolz invite request")}`}
              className="font-medium text-foreground hover:underline"
            >
              Request one
            </a>
          </>
        )}
        {mode === "signin" && !INVITE_ONLY && (
          <>
            New here?{" "}
            <button type="button" onClick={() => switchMode("signup")} className="font-medium text-foreground hover:underline">
              Create a free account
            </button>
          </>
        )}
        {mode === "signup" && (
          <>
            Already have an account?{" "}
            <button type="button" onClick={() => switchMode("signin")} className="font-medium text-foreground hover:underline">
              Sign in
            </button>
          </>
        )}
        {mode === "forgot" && (
          <button type="button" onClick={() => switchMode("signin")} className="font-medium text-foreground hover:underline">
            Back to sign in
          </button>
        )}
      </p>

      {mode === "signup" && (
        <p className="mt-4 text-center text-xs text-faint">
          By creating an account you agree to the{" "}
          <Link href="/terms" className="underline">Terms</Link> and{" "}
          <Link href="/privacy" className="underline">Privacy Policy</Link>.
        </p>
      )}
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
