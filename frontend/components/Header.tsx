"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LayoutGrid } from "lucide-react";

import AccountMenu from "@/components/AccountMenu";
import ThemeToggle from "@/components/ThemeToggle";
import Wordmark from "@/components/Wordmark";
import { HOSTED, SITE_NAME } from "@/lib/site";
import { DOMAIN_META, LIVE_DOMAINS, TOOLS_BY_CATEGORY, hiddenFromPublic } from "@/lib/tools";
import type { Tool } from "@/lib/tools";

function MenuItem({ tool, onNavigate }: { tool: Tool; onNavigate: () => void }) {
  const Icon = tool.icon;
  const label = (
    <>
      <span className="tile h-8 w-8 shrink-0">
        <Icon size={24} aria-hidden />
      </span>
      <span className="min-w-0 truncate text-sm">{tool.title}</span>
      {tool.isNew && (
        <span className="ml-1 shrink-0 text-[9px] font-semibold uppercase tracking-wider text-accent">
          New
        </span>
      )}
    </>
  );

  if (!tool.available) {
    return (
      <span
        aria-disabled
        title="Coming soon"
        className="flex cursor-not-allowed items-center gap-2.5 rounded-xl px-2 py-1.5 text-faint"
      >
        {label}
      </span>
    );
  }

  return (
    <Link
      href={`/${tool.slug}`}
      onClick={onNavigate}
      className="group flex items-center gap-2.5 rounded-xl px-2 py-1.5 font-medium text-foreground/85 transition-colors hover:bg-accent/[0.07] hover:text-foreground"
    >
      {label}
    </Link>
  );
}

export default function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      if (!navRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={navRef} className="sticky top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4">
      <header
        className={`panel-solid mx-auto flex max-w-7xl items-center gap-1 px-2 transition-all duration-500 min-[360px]:px-3 sm:px-4 ${
          scrolled ? "h-14" : "h-16"
        }`}
      >
        <Link
          href="/"
          onClick={() => setOpen(false)}
          aria-label={`${SITE_NAME} home`}
          className="mr-1 flex shrink-0 items-center pl-1 sm:mr-3"
        >
          <Wordmark size="header" />
        </Link>

        {LIVE_DOMAINS.map((domain) => {
          const { href, label } = DOMAIN_META[domain];
          const current = pathname === href;
          return (
            <Link
              key={domain}
              href={href}
              onClick={() => setOpen(false)}
              aria-current={current ? "page" : undefined}
              className={`hidden rounded-xl px-3 py-2 text-sm font-medium transition-colors lg:block ${
                current
                  ? "bg-accent/[0.1] text-foreground"
                  : "text-foreground/75 hover:bg-accent/[0.07] hover:text-foreground"
              }`}
            >
              {label}
            </Link>
          );
        })}

        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="true"
          aria-label="All tools"
          onClick={() => setOpen((value) => !value)}
          className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2 text-sm font-medium transition-colors max-[360px]:px-1.5 min-[400px]:px-2.5 sm:px-3 ${
            open
              ? "bg-accent/[0.1] text-foreground"
              : "text-foreground/75 hover:bg-accent/[0.07] hover:text-foreground"
          }`}
        >
          {/* Below 400px the label gives way to an icon, so Sign in and the theme switch fit;
              below 360px the bar's spacing tightens too, or Sign in hangs past the edge. */}
          <LayoutGrid size={18} className="min-[400px]:hidden" aria-hidden />
          <span className="hidden min-[400px]:inline sm:hidden">Tools</span>
          <span className="hidden sm:inline">All tools</span>
          <ChevronDown
            size={15}
            className={`hidden transition-transform duration-300 min-[400px]:block ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>

        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-2">
          <ThemeToggle />
          {HOSTED ? (
            <AccountMenu />
          ) : (
            <span className="hidden items-center gap-2 rounded-full bg-ink/[0.06] px-3 py-1.5 text-[11px] font-medium text-muted shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.13)] md:flex">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              Files stay local
            </span>
          )}
        </div>
      </header>

      {open && (
        <div className="mx-auto mt-2 max-w-7xl">
          {/* The outline is drawn on the panel, so the list scrolls inside it rather than with it. */}
          <div className="panel-solid rise overflow-hidden">
            <div className="max-h-[calc(100dvh-6rem)] overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:p-6">
              {/* The hub links in the bar only fit from lg up, so below that they live here. */}
              <nav className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-5 lg:hidden">
                {LIVE_DOMAINS.map((domain) => {
                  const { href, label } = DOMAIN_META[domain];
                  return (
                    <Link
                      key={domain}
                      href={href}
                      onClick={() => setOpen(false)}
                      aria-current={pathname === href ? "page" : undefined}
                      className="btn-ghost px-3 py-2 text-center text-sm font-medium"
                    >
                      {label}
                    </Link>
                  );
                })}
              </nav>

              {/* Columns rather than a grid: categories differ in length, and
                  columns pack them without leaving holes. */}
              <div className="gap-6 sm:columns-2 lg:columns-3 xl:columns-4">
                {TOOLS_BY_CATEGORY.map(({ category, tools }) => (
                  <div key={category} className="mb-6 break-inside-avoid">
                    <h2 className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-faint">
                      {category}
                    </h2>
                    <ul className="space-y-0.5">
                      {tools.map((tool) => (
                        <li key={tool.slug} data-admin-only={hiddenFromPublic(tool) || undefined}>
                          <MenuItem tool={tool} onNavigate={() => setOpen(false)} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
