"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LayoutGrid } from "lucide-react";

import AccountMenu from "@/components/AccountMenu";
import HomeLink from "@/components/HomeLink";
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
        <span className="ml-1 shrink-0 text-[11px] font-semibold text-accent">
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
    <div ref={navRef} className="sticky top-0 z-50 px-2 pt-3 sm:px-5 sm:pt-4">
      {/* Only what every page needs, in the middle: the logo, all tools, the theme and the account. */}
      <header
        className={`site-bar mx-auto flex w-fit max-w-full items-center gap-0.5 rounded-full pl-2 pr-1.5 transition-all duration-500 sm:gap-1 sm:pl-3 sm:pr-2 ${
          scrolled ? "h-12 sm:h-13" : "h-13 sm:h-15"
        }`}
      >
        <HomeLink
          onClick={() => setOpen(false)}
          aria-label={`${SITE_NAME} home`}
          className="mr-1 flex shrink-0 items-center rounded-full sm:mr-3"
        >
          <Wordmark size="header" />
        </HomeLink>

        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="true"
          aria-label="All tools"
          onClick={() => setOpen((value) => !value)}
          className={`flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-sm font-semibold transition-colors sm:h-10 sm:px-4 ${
            open ? "bg-fill text-on-fill" : "text-foreground/80 hover:bg-accent/[0.1] hover:text-foreground"
          }`}
        >
          {/* On the smallest phones the label gives way to an icon, so everything still fits on one line. */}
          <LayoutGrid size={18} className="min-[360px]:hidden" aria-hidden />
          <span className="hidden min-[360px]:inline sm:hidden">Tools</span>
          <span className="hidden sm:inline">All tools</span>
          <ChevronDown
            size={15}
            className={`hidden transition-transform duration-300 min-[360px]:block ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>

        <ThemeToggle />
        {HOSTED && <AccountMenu />}
      </header>

      {open && (
        <div className="absolute inset-x-2 top-full mx-auto mt-2 max-w-7xl sm:inset-x-5">
          {/* The outline is drawn on the panel, so the list scrolls inside it rather than with it. */}
          <div className="panel-solid rise overflow-hidden">
            <div className="no-bar max-h-[calc(100dvh-6rem)] overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:p-6">
              <nav aria-label="Kinds of tools" className="mb-6 flex flex-wrap gap-2">
                {LIVE_DOMAINS.map((domain) => {
                  const { href, title } = DOMAIN_META[domain];
                  return (
                    <Link
                      key={domain}
                      href={href}
                      data-domain={domain}
                      onClick={() => setOpen(false)}
                      aria-current={pathname === href ? "page" : undefined}
                      className="domain-pill"
                    >
                      {title}
                    </Link>
                  );
                })}
              </nav>

              {/* Columns rather than a grid: categories differ in length, and
                  columns pack them without leaving holes. */}
              <div className="gap-6 sm:columns-2 lg:columns-3 xl:columns-4">
                {TOOLS_BY_CATEGORY.map(({ category, tools }) => (
                  <div key={category} className="mb-6 break-inside-avoid">
                    <h2 className="mb-2 px-2 text-sm font-semibold">
                      {category}
                    </h2>
                    <ul className="space-y-0.5">
                      {tools.map((tool) => (
                        <li key={tool.slug} data-domain={tool.domain} data-admin-only={hiddenFromPublic(tool) || undefined}>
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
