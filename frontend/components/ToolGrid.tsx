"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";

import { useAuth } from "@/lib/auth";
import { CATEGORIES, DOMAIN_META, LIVE_DOMAINS, TOOLS, hiddenFromPublic, toolsInDomain } from "@/lib/tools";
import type { Category, Domain, Tool } from "@/lib/tools";

type Filter = Category | "All";

function ToolCard({ tool }: { tool: Tool }) {
  const Icon = tool.icon;

  const body = (
    <>
      {tool.isNew && (
        <span className="absolute right-4 top-4 z-10 rounded-full bg-accent/[0.09] px-2.5 py-0.5 text-xs font-semibold text-accent">
          New
        </span>
      )}
      {!tool.available && !tool.isNew && (
        <span className="absolute right-4 top-4 z-10 rounded-full bg-ink/[0.07] px-2.5 py-0.5 text-xs font-semibold text-muted">
          Soon
        </span>
      )}

      <span className="tile relative z-10 h-12 w-12 shrink-0 sm:h-14 sm:w-14">
        <Icon size={46} className="max-sm:h-[38px] max-sm:w-[38px]" aria-hidden />
      </span>

      {/* On a phone the words stand beside the drawing, so a long list stays short. */}
      <div className="relative z-10 min-w-0">
        <h2
          className={`flex items-center gap-1.5 text-[17px] font-semibold tracking-tight sm:mt-5 ${
            tool.isNew || !tool.available ? "max-sm:pr-12" : ""
          }`}
        >
          {tool.title}
          {tool.available && (
            <ArrowUpRight
              size={15}
              aria-hidden
              className="-translate-x-1 opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-70"
            />
          )}
        </h2>
        <p className="mt-1 text-[14.5px] leading-relaxed text-muted sm:mt-2">{tool.description}</p>
      </div>
    </>
  );

  const shared = "glass group relative overflow-hidden";

  if (!tool.available) {
    return (
      <div
        aria-disabled
        title="Coming soon"
        className={`${shared} flex h-full cursor-not-allowed gap-4 p-4 opacity-55 sm:flex-col sm:gap-0 sm:p-6`}
      >
        {body}
      </div>
    );
  }

  return (
    <div className={`${shared} card-lift h-full`}>
      <Link href={`/${tool.slug}`} className="flex h-full gap-4 p-4 sm:flex-col sm:gap-0 sm:p-6">
        {body}
      </Link>
    </div>
  );
}

/**
 * Pill filter whose selection slides between options instead of blinking.
 *
 * The options stay on one line. Where they do not fit (a phone), the row
 * scrolls sideways inside the pill, with faded edges to show there is more,
 * rather than wrapping into a second row the thumb cannot follow.
 */
function Segmented({
  options,
  value,
  onChange,
}: {
  options: Filter[];
  value: Filter;
  onChange: (value: Filter) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const buttonsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const [thumb, setThumb] = useState({ x: 0, width: 0, height: 0, ready: false });
  const [fade, setFade] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const track = trackRef.current;
    const active = buttonsRef.current[options.indexOf(value)];
    if (!track || !active) return;

    // The thumb lives inside the scrolling row, so its offset is measured
    // against the row's content: add back however far the row is scrolled.
    const trackBox = track.getBoundingClientRect();
    const activeBox = active.getBoundingClientRect();
    setThumb({
      x: activeBox.left - trackBox.left + track.scrollLeft,
      width: activeBox.width,
      height: activeBox.height,
      ready: true,
    });
  }, [options, value]);

  const updateFade = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const overflow = track.scrollWidth - track.clientWidth;
    const start = overflow > 1 && track.scrollLeft > 1;
    const end = overflow > 1 && track.scrollLeft < overflow - 1;
    // Runs on every scroll frame: only re-render when an edge actually changes.
    setFade((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }, []);

  useLayoutEffect(() => {
    measure();
    updateFade();
  }, [measure, updateFade]);

  useEffect(() => {
    const onResize = () => {
      measure();
      updateFade();
    };
    window.addEventListener("resize", onResize);
    // Web fonts can land after the first measure and change every pill's width.
    document.fonts?.ready.then(onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [measure, updateFade]);

  // Bring the chosen pill into view, centred where the row allows.
  useEffect(() => {
    const track = trackRef.current;
    const active = buttonsRef.current[options.indexOf(value)];
    if (!track || !active || track.scrollWidth <= track.clientWidth) return;

    const trackBox = track.getBoundingClientRect();
    const activeBox = active.getBoundingClientRect();
    const left =
      activeBox.left - trackBox.left + track.scrollLeft - (track.clientWidth - activeBox.width) / 2;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({ left, behavior: reduce ? "auto" : "smooth" });
  }, [options, value]);

  return (
    <div className="glass segmented mx-auto w-fit max-w-full">
      <div
        ref={trackRef}
        className="segmented-track"
        data-fade-start={fade.start || undefined}
        data-fade-end={fade.end || undefined}
        onScroll={updateFade}
      >
        <span
          aria-hidden
          className="segmented-thumb"
          style={{
            transform: `translateX(${thumb.x}px)`,
            width: thumb.width,
            height: thumb.height,
            opacity: thumb.ready ? 1 : 0,
          }}
        />
        {options.map((option, index) => (
          <button
            key={option}
            ref={(node) => {
              buttonsRef.current[index] = node;
            }}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={`relative z-10 shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors duration-300 ${
              value === option ? "text-on-fill" : "text-muted hover:text-foreground"
            }`}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

/** How many columns are left in the last row of a grid, per screen size, as the classes Tailwind can see. */
const REST = {
  two: ["sm:col-span-2", "sm:col-span-1"],
  three: ["lg:col-span-3", "lg:col-span-2", "lg:col-span-1"],
  four: ["xl:col-span-4", "xl:col-span-3", "xl:col-span-2", "xl:col-span-1"],
};

/** The way to the other hubs. It is as wide as the gap after the last tool, so no row ends in empty space. */
function MoreCard({ domain, after }: { domain?: Domain; after: number }) {
  const span = [REST.two[after % 2], REST.three[after % 3], REST.four[after % 4]].join(" ");
  return (
    <div className={`more-card ${span}`}>
      <h2>Working with something else?</h2>
      <div className="flex flex-wrap gap-2">
        {LIVE_DOMAINS.filter((other) => other !== domain).map((other) => (
          <Link key={other} href={DOMAIN_META[other].href}>
            {DOMAIN_META[other].label}
          </Link>
        ))}
      </div>
    </div>
  );
}

/**
 * Takes a domain name rather than the tools themselves: a Tool carries its icon
 * component, and a React component cannot cross the server/client boundary as a
 * prop. The client resolves the list from the shared registry instead.
 */
export default function ToolGrid({ domain }: { domain?: Domain }) {
  const tools = domain ? toolsInDomain(domain, true) : TOOLS;
  const { admin } = useAuth();
  const [filter, setFilter] = useState<Filter>("All");

  // Only the categories present in this set: a hub with three tools should not
  // offer six filters that mostly empty the grid.
  const present = CATEGORIES.filter((category) =>
    tools.some((tool) => tool.category === category),
  );
  const options: Filter[] = ["All", ...present];
  const active = options.includes(filter) ? filter : "All";
  const visible =
    active === "All" ? tools : tools.filter((tool) => tool.category === active);
  // Admin tools are in the list but hidden by CSS from everyone else, so they only count for an admin.
  const shown = visible.filter((tool) => admin === true || !hiddenFromPublic(tool)).length;

  return (
    <>
      {present.length > 1 && (
        <div className="relative -mt-7">
          <Segmented options={options} value={active} onChange={setFilter} />
        </div>
      )}

      <div
        // Remounting on filter change replays the entrance, so a switch reads
        // as the set being rebuilt rather than items silently disappearing.
        key={active}
        className="mt-8 grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4"
      >
        {visible.map((tool, index) => (
          <div
            key={tool.slug}
            className="rise h-full"
            data-admin-only={hiddenFromPublic(tool) || undefined}
            // Staggered by CSS, not by an observer: the cards are the page, and
            // they must not depend on an intersection callback to be visible.
            style={{ animationDelay: `${Math.min(index, 10) * 45}ms` }}
          >
            <ToolCard tool={tool} />
          </div>
        ))}
        <MoreCard domain={domain} after={shown} />
      </div>
    </>
  );
}
