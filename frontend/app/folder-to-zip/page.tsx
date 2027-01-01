"use client";

import { useRef, useState } from "react";

import CompletedState from "@/components/CompletedState";
import ToolShell from "@/components/ToolShell";
import UploadZone from "@/components/UploadZone";
import { ApiError, zipFiles } from "@/lib/api";
import type { ProcessResult, UploadedFile } from "@/lib/api";
import { useUpload } from "@/lib/useUpload";

/** The picked folder's own name, when everything sits under one. */
function archiveName(paths: string[]): string {
  const roots = new Set(paths.map((path) => path.split("/")[0]));
  return roots.size === 1 && paths[0].includes("/") ? [...roots][0] : "folder";
}

export default function FolderToZipPage() {
  const [zipping, setZipping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  const pathsRef = useRef<string[]>([]);
  const upload = useUpload({ kind: "any", onDone: zipUploaded, onError: setError });

  function handleFolder(files: File[], paths: string[]) {
    if (files.length === 0) {
      setError("That folder has no files in it.");
      return;
    }
    pathsRef.current = paths;
    upload.start(files);
  }

  async function zipUploaded(uploaded: UploadedFile[]) {
    const paths = pathsRef.current;
    setZipping(true);
    try {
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
      setZipping(false);
    }
  }

  function reset() {
    setResult(null);
    setError(null);
  }

  return (
    <ToolShell
      title="Folder to ZIP"
      slug="folder-to-zip"
      description="Zip a whole folder, subfolders included, with no size limit."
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
      ) : (
        <UploadZone
          label={zipping ? "Zipping…" : "Choose a folder"}
          accept="*/*"
          directory
          disabled={zipping}
          upload={upload}
          hint="Every file inside is kept at its place in the folder. Empty subfolders are left out."
          onFiles={handleFolder}
        />
      )}
    </ToolShell>
  );
}
