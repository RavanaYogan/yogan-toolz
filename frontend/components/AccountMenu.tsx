"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LogOut, UserRound, UsersRound } from "lucide-react";

import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

/** Sign-in button, or the signed-in user's menu. Hosted site only. */
export default function AccountMenu() {
  const { user, loading, admin } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  if (loading) return <span className="ml-auto h-9 w-20" aria-hidden />;

  if (!user) {
    if (pathname === "/login") return <span className="ml-auto" />;
    return (
      <Link
        href={`/login?next=${encodeURIComponent(pathname)}`}
        className="btn-liquid ml-auto shrink-0 whitespace-nowrap px-3.5 py-2 text-sm font-semibold max-[360px]:px-2.5 max-[360px]:text-[13px] sm:px-4"
      >
        Sign in
      </Link>
    );
  }

  async function signOut() {
    setOpen(false);
    await supabase?.auth.signOut();
    router.push("/");
  }

  return (
    <div ref={menuRef} className="relative ml-auto">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent/[0.07] hover:text-foreground"
      >
        <UserRound size={16} aria-hidden />
        <span className="hidden max-w-40 truncate sm:inline">{user.email}</span>
      </button>
      {open && (
        // The wrapper places the menu: panel-solid sets position: relative, which beats Tailwind's absolute.
        <div className="absolute right-0 top-full z-50 mt-2 w-56">
          <div className="panel-solid p-2">
            <p className="truncate px-3 py-2 text-xs text-faint">{user.email}</p>
            {admin === true && (
              <Link
                href="/admin/people"
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-foreground/85 hover:bg-accent/[0.07]"
              >
                <UsersRound size={15} aria-hidden />
                Manage people
              </Link>
            )}
            <button
              type="button"
              onClick={signOut}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-foreground/85 hover:bg-accent/[0.07]"
            >
              <LogOut size={15} aria-hidden />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
