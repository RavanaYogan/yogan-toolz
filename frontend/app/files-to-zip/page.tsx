"use client";

import { useRef, useState } from "react";

import CompletedState from "@/components/CompletedState";
import ToolShell from "@/components/ToolShell";
import UploadStatus from "@/components/UploadStatus";
import UploadZone from "@/components/UploadZone";
import { ApiError, zipFiles } from "@/lib/api";
import type { ProcessResult, UploadedFile } from "@/lib/api";
import { useUpload } from "@/lib/useUpload";

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(Math.round(bytes / 1024), 1)} KB`;
}

/**
 * Archive names for the files, in order. A ZIP cannot hold two entries with one
 * name, so a repeat becomes "name (2).ext", then "(3)", and so on.
 */
function uniqueNames(files: File[]): string[] {
  const taken = new Set<string>();
  return files.map((file) => {
    const dot = file.name.lastIndexOf(".");
    const stem = dot > 0 ? file.name.slice(0, dot) : file.name;
    const suffix = dot > 0 ? file.name.slice(dot) : "";
    let name = file.name;
    for (let copy = 2; taken.has(name); copy += 1) {
      name = `${stem} (${copy})${suffix}`;
    }
    taken.add(name);
    return name;
  });
}

export default function FilesToZipPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [zipping, setZipping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const addMoreRef = useRef<HTMLInputElement>(null);

  const upload = useUpload({ kind: "any", onDone: zipUploaded, onError: setError });

  async function zipUploaded(uploaded: UploadedFile[], picked: File[]) {
    const names = uniqueNames(picked);
    setZipping(true);
    try {
      setResult(
        await zipFiles(
          uploaded.map((file, index) => ({ file_id: file.file_id, path: names[index] })),
          picked.length === 1 ? picked[0].name : "files",
        ),
      );
    } catch (zipError) {
      setError(
        zipError instanceof ApiError
          ? zipError.message
          : "Zipping failed. Please try again.",
      );
    } finally {
      setZipping(false);
    }
  }

  function reset() {
    setFiles([]);
    setResult(null);
    setError(null);
  }

  const busy = upload.progress !== null || zipping;
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);

  return (
    <ToolShell
      title="Files to ZIP"
      slug="files-to-zip"
      description="Pick any files, of any type, and pack them into one ZIP."
    >
      {error && (
        <p
          role="alert"
          className="mb-6 rounded-2xl bg-red-50 px-4 py-3.5 text-sm text-red-800 dark:bg-red-950 dark:text-red-200 shadow-[inset_0_0_0_1px_rgb(248_113_113/0.35)]"
        >
          {error}
        </p>
      )}

      {result ? (
        <CompletedState result={result} onReset={reset} />
      ) : files.length === 0 ? (
        <UploadZone
          label="Choose files"
          accept="*/*"
          multiple
          hint="Any type, any size."
          onFiles={(selected) => setFiles(selected)}
        />
      ) : (
        <div className="work">
          <p className="mb-4 text-sm text-muted">
            {files.length} {files.length === 1 ? "file" : "files"} · {formatSize(totalBytes)}
          </p>

          <ul className="space-y-2">
            {files.map((file, index) => (
              <li
                key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                className="glass flex items-center gap-4 p-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{file.name}</p>
                  <p className="text-sm text-muted">{formatSize(file.size)}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${file.name}`}
                  disabled={busy}
                  onClick={() =>
                    setFiles((current) => current.filter((_, i) => i !== index))
                  }
                  className="px-2 text-faint transition-colors hover:text-accent disabled:opacity-25"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>

          <button
            type="button"
            disabled={busy}
            onClick={() => addMoreRef.current?.click()}
            className="mt-4 text-sm text-accent transition-opacity hover:opacity-75 disabled:opacity-40"
          >
            + Add more files
          </button>
          <input
            ref={addMoreRef}
            type="file"
            multiple
            hidden
            onChange={(event) => {
              const added = Array.from(event.target.files ?? []);
              setFiles((current) => [...current, ...added]);
              event.target.value = "";
            }}
          />

          <button
            type="button"
            onClick={() => upload.start(files)}
            disabled={busy}
            className="btn-liquid mt-8 w-full px-8 py-4 text-lg font-semibold"
          >
            {zipping ? "Zipping…" : "Create ZIP"}
          </button>
          <UploadStatus upload={{ ...upload, retry: null }} />
        </div>
      )}
    </ToolShell>
  );
}
