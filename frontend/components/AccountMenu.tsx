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

  const round =
    "grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors sm:h-10 sm:w-10";
  const outline = "text-foreground/80 shadow-[inset_0_0_0_1.5px_var(--line)] hover:bg-accent/[0.1] hover:text-foreground";

  if (loading) return <span className={round} aria-hidden />;

  if (!user) {
    // On the sign-in page itself there is nowhere else to go.
    if (pathname === "/login") return null;
    return (
      <Link
        href={`/login?next=${encodeURIComponent(pathname)}`}
        aria-label="Sign in"
        title="Sign in"
        className={`${round} ${outline}`}
      >
        <UserRound size={18} aria-hidden />
      </Link>
    );
  }

  async function signOut() {
    setOpen(false);
    await supabase?.auth.signOut();
    router.push("/");
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((value) => !value)}
        aria-label="Your account"
        title={user.email}
        // Filled once somebody is signed in, so the two states never look alike.
        className={`${round} cursor-pointer bg-fill text-on-fill hover:bg-fill-strong`}
      >
        <UserRound size={18} aria-hidden />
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
