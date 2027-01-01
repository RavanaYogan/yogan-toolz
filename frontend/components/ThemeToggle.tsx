"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

import { applyTheme, currentTheme, subscribeToTheme } from "@/lib/theme";

/** The light or dark switch in the header: a compact sun or moon button. */
export default function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeToTheme, currentTheme, () => "light" as const);
  const next = theme === "dark" ? "light" : "dark";
  const label = `Switch to ${next} theme`;
  const Icon = theme === "dark" ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={() => applyTheme(next, true)}
      aria-label={label}
      title={label}
      className="group grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full text-foreground/80 transition-colors hover:bg-accent/[0.1] hover:text-foreground sm:h-10 sm:w-10"
    >
      <Icon size={18} aria-hidden className="transition-transform duration-300 group-hover:rotate-12" />
    </button>
  );
}
