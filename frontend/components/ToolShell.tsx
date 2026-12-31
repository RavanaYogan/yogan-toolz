import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

import AuthGate from "@/components/AuthGate";
import { TOOLS } from "@/lib/tools";

type Props = {
  title: string;
  description: string;
  /** Tool slug, used to pick the icon and hue. Falls back to a neutral pane. */
  slug?: string;
  /** False for tools that work in the browser alone, like PDF Reader: no sign-in needed. */
  requiresSignIn?: boolean;
  /** For admins only, for a page that is not a tool. Tools say so in lib/tools.ts. */
  adminOnly?: boolean;
  children: ReactNode;
};

export default function ToolShell({
  title,
  description,
  slug,
  requiresSignIn = true,
  adminOnly = false,
  children,
}: Props) {
  const tool = slug ? TOOLS.find((entry) => entry.slug === slug) : undefined;
  const Icon = tool?.icon;

  return (
    <main className="mx-auto w-full max-w-3xl px-6 pb-24 pt-12">
      <Link
        href="/"
        className="btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft size={14} aria-hidden />
        All tools
      </Link>

      <div className="rise mt-7 flex items-start gap-4">
        {Icon && tool && (
          <span className="tile h-16 w-16 shrink-0">
            <Icon size={54} aria-hidden />
          </span>
        )}
        <div>
          <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
          <p className="mt-2 text-muted">{description}</p>
        </div>
      </div>

      <div className="mt-10">
        {requiresSignIn ? <AuthGate adminOnly={adminOnly || tool?.adminOnly}>{children}</AuthGate> : children}
      </div>
    </main>
  );
}
