"use client";

import { useState } from "react";

import CompletedState from "@/components/CompletedState";
import ToolShell from "@/components/ToolShell";
import UploadZone from "@/components/UploadZone";
import { ApiError, uploadMany, zipFiles } from "@/lib/api";
import type { ProcessResult } from "@/lib/api";

/** The picked folder's own name, when everything sits under one. */
function archiveName(paths: string[]): string {
  const roots = new Set(paths.map((path) => path.split("/")[0]));
  return roots.size === 1 && paths[0].includes("/") ? [...roots][0] : "folder";
}

export default function FolderToZipPage() {
  const [progress, setProgress] = useState<{ done: number; total: number; percent: number } | null>(
    null,
  );
  const [zipping, setZipping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  async function handleFolder(files: File[], paths: string[]) {
    setError(null);
    if (files.length === 0) {
      setError("That folder has no files in it.");
      return;
    }

    setProgress({ done: 0, total: files.length, percent: 0 });
    try {
      const uploaded = await uploadMany(files, "any", (done, percent) =>
        setProgress({ done, total: files.length, percent }),
      );
      setZipping(true);
      setResult(
        await zipFiles(
          uploaded.map((file, index) => ({ file_id: file.file_id, path: paths[index] })),
          archiveName(paths),
        ),
      );
    } catch (zipError) {
      setError(
        zipError instanceof ApiError
          ? zipError.message
          : "Zipping failed. Please try again.",
      );
    } finally {
      setProgress(null);
      setZipping(false);
    }
  }

  function reset() {
    setResult(null);
    setError(null);
  }

  const busy = progress !== null;
  const label = zipping
    ? "Zipping…"
    : progress
      ? `Uploading ${progress.done} / ${progress.total} · ${progress.percent}%`
      : "Choose a folder";

  return (
    <ToolShell
      title="Folder to ZIP"
      slug="folder-to-zip"
      description="Zip a whole folder, subfolders included, with no size limit."
    >
      {error && (
        <p
          role="alert"
          className="mb-6 rounded-2xl bg-red-500/12 px-4 py-3.5 text-sm text-red-700 dark:text-red-200 shadow-[inset_0_0_0_1px_rgb(248_113_113/0.35)]"
        >
          {error}
        </p>
      )}

      {result ? (
        <CompletedState result={result} onReset={reset} />
      ) : (
        <UploadZone
          label={label}
          accept="*/*"
          directory
          disabled={busy}
          hint="Every file inside is kept at its place in the folder. Empty subfolders are left out."
          onFiles={handleFolder}
        />
      )}
    </ToolShell>
  );
}
