import type { ReactNode } from "react";

import Ribbons from "@/components/Ribbons";

export const AUTH_INPUT_CLASS =
  "w-full rounded-2xl bg-ink/[0.05] px-4 py-3 text-sm text-foreground shadow-[inset_0_1px_0_rgb(var(--ink-rgb)/0.17),inset_0_0_0_1px_rgb(var(--ink-rgb)/0.14)] outline-none transition-all placeholder:text-faint focus:bg-white/[0.08] focus:shadow-[inset_0_0_0_1px_rgb(var(--accent-rgb)/0.6),0_0_0_4px_rgb(var(--accent-rgb)/0.12)]";

/** The card every sign-in screen sits in, on a screen full of the site's red. */
export default function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <main data-domain="pdf" className="ink-page">
      <Ribbons />
      <div className="glass rise w-full max-w-md p-7 sm:p-10">
        <h1 className="text-center text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
        {subtitle && <p className="mt-3 text-center text-[15px] leading-relaxed text-muted">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </main>
  );
}
