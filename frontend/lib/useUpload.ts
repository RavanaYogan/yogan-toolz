"use client";

import { useEffect, useRef, useState } from "react";

import { ApiError, UPLOAD_CANCELLED, uploadMany } from "@/lib/api";
import type { UploadKind, UploadProgress, UploadedFile } from "@/lib/api";

export type Upload = {
  /** Null when nothing is being uploaded. */
  progress: UploadProgress | null;
  start: (files: File[]) => Promise<void>;
  cancel: () => void;
  /** Sends what is still missing of a failed upload. Null when there is nothing to retry. */
  retry: (() => void) | null;
};

/** One upload at a time for a page: its progress, cancelling and retrying. */
export function useUpload({
  kind = "pdf",
  tool,
  onDone,
  onError,
}: {
  kind?: UploadKind;
  /** The tool's slug, for videos: they may be larger than other uploads. */
  tool?: string;
  onDone: (uploaded: UploadedFile[], files: File[]) => void | Promise<void>;
  onError: (message: string | null) => void;
}): Upload {
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [failed, setFailed] = useState<File[] | null>(null);
  const controller = useRef<AbortController | null>(null);

  // Leaving the page stops the upload.
  useEffect(() => () => controller.current?.abort(), []);

  async function start(files: File[]) {
    if (files.length === 0 || controller.current) return;
    const current = new AbortController();
    controller.current = current;
    onError(null);
    setFailed(null);
    setProgress({ phase: "uploading", percent: 0, done: 0, total: files.length });
    try {
      const uploaded = await uploadMany(files, kind, setProgress, current.signal, tool);
      setProgress(null);
      await onDone(uploaded, files);
    } catch (uploadError) {
      if (current.signal.aborted) return;
      onError(
        uploadError instanceof ApiError ? uploadError.message : "Upload failed. Please try again.",
      );
      if (uploadError instanceof ApiError && uploadError.retryable) setFailed(files);
    } finally {
      controller.current = null;
      setProgress(null);
    }
  }

  return {
    progress,
    start,
    cancel: () => controller.current?.abort(UPLOAD_CANCELLED),
    retry: failed && (() => void start(failed)),
  };
}
