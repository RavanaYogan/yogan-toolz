"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { DOODLES, SignInDoodle } from "@/components/Doodles";
import { useAuth } from "@/lib/auth";
import { CONTACT_EMAIL, HOSTED, INVITE_ONLY, RETENTION_MINUTES } from "@/lib/site";

/**
 * On the hosted site a tool works only for a signed-in user, so every file is
 * tied to its owner. The page around it stays public, which keeps it indexable.
 * An `adminOnly` tool also needs the API to count that user as an admin.
 */
export default function AuthGate({ children, adminOnly = false }: { children: ReactNode; adminOnly?: boolean }) {
  const { user, loading, admin } = useAuth();
  const pathname = usePathname();

  if (!HOSTED) return <>{children}</>;
  if (user && adminOnly && admin !== true) {
    return admin === null ? <div className="glass h-64 animate-pulse" aria-busy="true" /> : <AdminsOnly />;
  }
  if (user) return <>{children}</>;

  if (loading) {
    return <div className="glass h-64 animate-pulse" aria-busy="true" />;
  }

  const next = encodeURIComponent(pathname);
  return (
    <div className="glass px-6 py-10 text-center sm:p-12">
      <span className="tile mx-auto flex h-16 w-16" aria-hidden>
        <SignInDoodle size={48} aria-hidden />
      </span>
      <h2 className="mt-6 text-2xl font-semibold tracking-tight">Sign in to use this tool</h2>
      <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-muted">
        {INVITE_ONLY ? "Invite-only for now, free for invited users." : "Free, with Google, GitHub or email."}{" "}
        Your files are private to your account and deleted automatically after{" "}
        {RETENTION_MINUTES} minutes.
      </p>
      <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link href={`/login?next=${next}`} className="btn-liquid px-8 py-3 font-semibold">
          Sign in
        </Link>
        {INVITE_ONLY ? (
          <a
            href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("YOGAN-Toolz invite request")}`}
            className="btn-ghost px-6 py-3 text-sm font-medium"
          >
            Request an invite
          </a>
        ) : (
          <Link href={`/login?mode=signup&next=${next}`} className="btn-ghost px-6 py-3 text-sm font-medium">
            Create a free account
          </Link>
        )}
      </div>
    </div>
  );
}

function AdminsOnly() {
  const Icon = DOODLES["protect-pdf"];
  return (
    <div className="glass p-10 text-center">
      <span className="tile mx-auto flex h-16 w-16" aria-hidden>
        <Icon size={48} aria-hidden />
      </span>
      <h2 className="mt-6 text-2xl font-semibold tracking-tight">This is for admins only</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">
        Your account can use every other tool on the site.
      </p>
      <Link href="/" className="btn-liquid mt-7 inline-block px-8 py-3 font-semibold">
        See all tools
      </Link>
    </div>
  );
}
