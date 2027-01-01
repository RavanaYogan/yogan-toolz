"use client";

import { AlertTriangle } from "lucide-react";

import { useBringIntoView } from "@/lib/useBringIntoView";

/** What went wrong with a tool, above its form. */
export default function ErrorNote({ message }: { message: string }) {
  const ref = useBringIntoView<HTMLDivElement>(message);

  return (
    <div
      ref={ref}
      role="alert"
      className="mb-6 flex scroll-mt-24 items-start gap-3 rounded-2xl bg-red-50 px-4 py-3.5 text-sm text-red-800 dark:bg-red-950 dark:text-red-200 shadow-[inset_0_0_0_1px_rgb(248_113_113/0.35)]"
    >
      <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
      {message}
    </div>
  );
}
