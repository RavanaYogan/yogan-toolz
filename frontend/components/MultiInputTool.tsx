"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";

import CompletedState from "@/components/CompletedState";
import ToolShell from "@/components/ToolShell";
import { ApiError, runTool } from "@/lib/api";
import type { ProcessResult } from "@/lib/api";

/**
 * Shell for tools fed by several uploads (UploadSlot), which the page owns.
 * Handles the run, the error banner and the finished state.
 */
export default function MultiInputTool({
  title,
  slug,
  description,
  endpoint,
  onReset,
  children,
}: {
  title: string;
  slug: string;
  description: string;
  endpoint: string;
  onReset: () => void;
  children: (args: {
    busy: boolean;
    run: (payload: Record<string, unknown>) => void;
    setError: (message: string | null) => void;
  }) => ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  async function run(payload: Record<string, unknown>) {
    setError(null);
    setBusy(true);
    try {
      setResult(await runTool(endpoint, payload));
    } catch (runError) {
      setError(runError instanceof ApiError ? runError.message : "Processing failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setResult(null);
    setError(null);
    onReset();
  }

  return (
    <ToolShell title={title} description={description} slug={slug}>
      {error && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-2xl bg-red-50 px-4 py-3.5 text-sm text-red-800 dark:bg-red-950 dark:text-red-200 shadow-[inset_0_0_0_1px_rgb(248_113_113/0.35)]"
        >
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
          {error}
        </div>
      )}
      {result ? (
        <CompletedState result={result} onReset={reset} />
      ) : (
        <div className="work rise">{children({ busy, run, setError })}</div>
      )}
    </ToolShell>
  );
}
