"use client";

import { useRef, useState } from "react";

import CompletedState from "@/components/CompletedState";
import ToolShell from "@/components/ToolShell";
import UploadZone from "@/components/UploadZone";
import { ApiError, runTool } from "@/lib/api";
import type { ProcessResult, UploadedFile } from "@/lib/api";
import { useUpload } from "@/lib/useUpload";
import { renderThumbnails } from "@/lib/thumbnails";
import type { Thumbnail } from "@/lib/thumbnails";

export default function OrganizePdfPage() {
  const [file, setFile] = useState<UploadedFile | null>(null);
  const [pages, setPages] = useState<Thumbnail[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const dragIndex = useRef<number | null>(null);

  const upload = useUpload({ onDone: openPages, onError: setError });

  async function openPages([uploaded]: UploadedFile[], [chosen]: File[]) {
    setBusy(true);
    try {
      setStatus("Rendering pages…");
      const thumbs = await renderThumbnails(chosen, (done, total) =>
        setStatus(`Rendering page ${done} of ${total}…`),
      );
      setFile(uploaded);
      setPages(thumbs);
    } catch (uploadError) {
      setError(
        uploadError instanceof ApiError
          ? uploadError.message
          : "Could not read that PDF. Please try another file.",
      );
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= pages.length) return;
    setPages((current) => {
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }

  async function organize() {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      setResult(
        await runTool("organize", {
          file_id: file.file_id,
          order: pages.map((page) => page.pageNumber),
        }),
      );
    } catch (runError) {
      setError(
        runError instanceof ApiError
          ? runError.message
          : "Processing failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setFile(null);
    setPages([]);
    setResult(null);
    setError(null);
  }

  const removedCount = (file?.page_count ?? 0) - pages.length;

  return (
    <ToolShell
      title="Organize PDF"
      slug="organize-pdf"
      description="Sort pages however you like. Drag to reorder, or delete the ones you don't need."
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
      ) : !file ? (
        <>
          <UploadZone
            label={busy ? status ?? "Working…" : "Upload your document"}
            disabled={busy}
            upload={upload}
            onFiles={(selected) => upload.start(selected.slice(0, 1))}
          />
          {status && (
            <p className="mt-4 text-center text-sm text-muted">
              {status}
            </p>
          )}
        </>
      ) : (
        <div>
          <p className="mb-4 text-sm text-muted">
            {file.filename} · {pages.length} of {file.page_count} pages kept
            {removedCount > 0 && ` · ${removedCount} removed`}
          </p>

          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {pages.map((page, index) => (
              <li
                key={page.pageNumber}
                draggable
                onDragStart={() => (dragIndex.current = index)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (dragIndex.current !== null) move(dragIndex.current, index);
                  dragIndex.current = null;
                }}
                className="glass group relative cursor-grab p-2 active:cursor-grabbing"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={page.dataUrl}
                  alt={`Page ${page.pageNumber}`}
                  className="w-full rounded"
                />
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-muted">
                    {index + 1}
                    <span className="text-faint">
                      {" "}
                      (was {page.pageNumber})
                    </span>
                  </span>
                  <span className="flex gap-1">
                    <button
                      type="button"
                      aria-label={`Move page ${page.pageNumber} earlier`}
                      disabled={index === 0}
                      onClick={() => move(index, index - 1)}
                      className="px-1 disabled:opacity-25"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      aria-label={`Move page ${page.pageNumber} later`}
                      disabled={index === pages.length - 1}
                      onClick={() => move(index, index + 1)}
                      className="px-1 disabled:opacity-25"
                    >
                      →
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete page ${page.pageNumber}`}
                      onClick={() =>
                        setPages((current) =>
                          current.filter((p) => p.pageNumber !== page.pageNumber),
                        )
                      }
                      className="px-1 text-faint transition-colors hover:text-accent"
                    >
                      ✕
                    </button>
                  </span>
                </div>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={organize}
            disabled={busy || pages.length === 0}
            className="mt-8 w-full rounded-lg bg-accent px-8 py-4 text-lg font-semibold text-white transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? "Working…" : "ORGANIZE PDF"}
          </button>
          {pages.length === 0 && (
            <p className="mt-3 text-center text-sm text-muted">
              Keep at least one page.
            </p>
          )}
        </div>
      )}
    </ToolShell>
  );
}
