"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";

import { getSessionInfo } from "@/lib/api";
import { supabase } from "@/lib/supabase";

type AuthState = {
  user: User | null;
  session: Session | null;
  /** True until the stored session has been read, so pages do not flash "signed out". */
  loading: boolean;
  /**
   * Whether the API counts this user as an admin; null while it is being asked.
   * Only a convenience for the page: the API checks it again on every admin call.
   */
  admin: boolean | null;
};

type SignIn = Omit<AuthState, "admin">;

const AuthContext = createContext<AuthState>({ user: null, session: null, loading: false, admin: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SignIn>({
    user: null,
    session: null,
    loading: supabase !== null,
  });
  /** The admin answer, kept with the user it is for so a new sign-in starts unknown. */
  const [adminFor, setAdminFor] = useState<{ userId: string; admin: boolean } | null>(null);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ user: session?.user ?? null, session, loading: false });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = state.user?.id;
  useEffect(() => {
    if (!supabase || !userId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    getSessionInfo()
      .then(({ expires_at: expiresAt, admin }) => {
        if (cancelled) return;
        setAdminFor({ userId, admin });
        if (expiresAt === null) return;
        const remaining = Math.max(0, expiresAt * 1000 - Date.now());
        timer = setTimeout(() => void supabase?.auth.signOut(), remaining);
      })
      .catch(() => {
        // API unreachable or access refused: the next tool call reports it.
        if (!cancelled) setAdminFor({ userId, admin: false });
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userId]);

  // Self-hosted, whoever runs it is the admin; signed out on the hosted site, nobody is.
  let admin: boolean | null = true;
  if (supabase) admin = !userId ? false : adminFor?.userId === userId ? adminFor.admin : null;

  // Read by the CSS rule that hides admin tools in lists (globals.css).
  useEffect(() => {
    document.documentElement.dataset.admin = admin ? "yes" : "no";
  }, [admin]);

  const value = useMemo(() => ({ ...state, admin }), [state, admin]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}
