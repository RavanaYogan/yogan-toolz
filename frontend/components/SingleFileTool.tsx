"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, FileCheck2, X } from "lucide-react";
import type { ReactNode } from "react";

import CompletedState from "@/components/CompletedState";
import ToolShell from "@/components/ToolShell";
import UploadZone from "@/components/UploadZone";
import { ApiError, imagePreviewUrl } from "@/lib/api";
import type { ProcessResult, UploadKind, UploadedFile } from "@/lib/api";
import { useUpload } from "@/lib/useUpload";

type Props = {
  title: string;
  description: string;
  /** Tool slug, so the shell can show the tool's icon and hue. */
  slug?: string;
  /** Label on the upload button before a file is chosen. */
  uploadLabel?: string;
  /** What the tool takes, spelled out under the upload button. */
  uploadHint?: string;
  accept?: string;
  kind?: UploadKind;
  /** Takes the file without uploading it, or returns null to have it uploaded. */
  openLocally?: (file: File) => Promise<UploadedFile | null>;
  /** Renders the tool's controls. Only called once a file has validated. */
  controls: (args: {
    file: UploadedFile;
    busy: boolean;
    run: (payload: Record<string, unknown>) => void;
    /**
     * Object URL for the upload as the browser already holds it, so a tool can
     * show or play what it is about to act on. Null unless an image, audio or video upload.
     */
    inputUrl: string | null;
    /** The file as the user picked it, for tools that draw its pages in the browser. */
    sourceFile: File | null;
  }) => ReactNode;
  /** Tool endpoint name, e.g. "split" for POST /api/v1/tools/split. */
  endpoint: string;
  onRun: (
    endpoint: string,
    payload: Record<string, unknown>,
  ) => Promise<ProcessResult>;
};

/** 75.5 -> "1:15.5", short clips stay in plain seconds. */
export function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = (seconds - minutes * 60).toFixed(1).padStart(4, "0");
  return `${minutes}:${rest}`;
}

/** What to say about an accepted upload, which differs by what it is. */
function fileSummary(file: UploadedFile): string {
  if (file.kind === "video") {
    const seconds = Number(file.details?.duration_seconds ?? 0);
    const parts = [
      seconds ? `${seconds.toFixed(1)}s` : null,
      file.details?.resolution ?? null,
      file.details?.fps ? `${Math.round(Number(file.details.fps))} fps` : null,
    ].filter(Boolean);
    return parts.join(" · ") || "Video";
  }
  if (file.kind === "image") {
    const parts = [
      file.details?.resolution ?? null,
      file.details?.image_format ?? null,
    ].filter(Boolean);
    return parts.join(" · ") || "Image";
  }
  if (file.kind === "audio") {
    const seconds = Number(file.details?.duration_seconds ?? 0);
    const parts = [
      seconds ? formatSeconds(seconds) : null,
      file.details?.format ?? null,
    ].filter(Boolean);
    return parts.join(" · ") || "Audio";
  }
  if (file.kind === "text") {
    const lines = Number(file.details?.lines ?? 0);
    const parts = [
      lines ? `${lines.toLocaleString()} ${lines === 1 ? "line" : "lines"}` : null,
      file.details?.encoding ?? null,
    ].filter(Boolean);
    return parts.join(" · ") || "Text";
  }
  if (file.kind === "zip") {
    const files = Number(file.details?.files ?? 0);
    return files ? `${files} ${files === 1 ? "file" : "files"} inside` : "ZIP archive";
  }
  if (file.kind !== "pdf") return "Ready";
  // An encrypted PDF reports 0 pages: they cannot be counted without the
  // password. Say that rather than claim "0 pages".
  if (file.encrypted) return "Password protected";
  return `${file.page_count} ${file.page_count === 1 ? "page" : "pages"}`;
}

export default function SingleFileTool({
  title,
  description,
  slug,
  uploadLabel = "Upload your document",
  uploadHint,
  accept = "application/pdf",
  kind = "pdf",
  openLocally,
  controls,
  endpoint,
  onRun,
}: Props) {
  const [file, setFile] = useState<UploadedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);
  // The "before" image is the copy the browser already has. Reading it back
  // from the API instead would mean a second request for bytes that never
  // left this machine, and an audit entry for a file nobody downloaded.
  const [inputUrl, setInputUrl] = useState<string | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const inputUrlRef = useRef<string | null>(null);

  function releaseInputUrl() {
    if (inputUrlRef.current) {
      URL.revokeObjectURL(inputUrlRef.current);
      inputUrlRef.current = null;
    }
  }

  useEffect(() => releaseInputUrl, []);

  const upload = useUpload({ kind, tool: endpoint, onDone: openUploaded, onError: setError });

  async function pick(picked: File) {
    if (!openLocally) {
      upload.start([picked]);
      return;
    }
    setError(null);
    setBusy(true);
    const local = await openLocally(picked).catch(() => null);
    setBusy(false);
    if (local) await openUploaded([local], [picked]);
    else upload.start([picked]);
  }

  async function openUploaded([uploaded]: UploadedFile[], [picked]: File[]) {
    setBusy(true);
    try {
      releaseInputUrl();
      if (kind === "image" || kind === "audio" || kind === "video") {
        const url =
          kind === "image"
            ? await imagePreviewUrl(picked, uploaded)
            : URL.createObjectURL(picked);
        inputUrlRef.current = url;
        setInputUrl(url);
      } else {
        setInputUrl(null);
      }
      setSourceFile(picked);
      setFile(uploaded);
    } finally {
      setBusy(false);
    }
  }

  async function run(payload: Record<string, unknown>) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      setResult(await onRun(endpoint, { file_id: file.file_id, ...payload }));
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
    releaseInputUrl();
    setInputUrl(null);
    setSourceFile(null);
    setFile(null);
    setResult(null);
    setError(null);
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
        <CompletedState
          result={result}
          onReset={reset}
          beforeUrl={kind === "image" ? inputUrl : null}
        />
      ) : !file ? (
        <UploadZone
          label={busy ? "Opening…" : uploadLabel}
          accept={accept}
          hint={uploadHint}
          disabled={busy}
          upload={upload}
          onFiles={([picked]) => pick(picked)}
        />
      ) : (
        <div className="work rise">
          <div className="glass mb-7 flex items-center gap-3.5 p-4">
            {inputUrl && kind === "image" ? (
              /* eslint-disable-next-line @next/next/no-img-element -- a local
                 blob of the user's own upload, not a build-time asset. */
              <img
                src={inputUrl}
                alt=""
                className="h-11 w-11 shrink-0 rounded-xl object-cover shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.19)]"
              />
            ) : (
              <span
                className="tile h-11 w-11 shrink-0"
                style={{
                  ["--tile-tint" as string]: "#dcfce7",
                  ["--tile-ink" as string]: "#15803d",
                  ["--tile-glow" as string]: "#86efac",
                }}
              >
                <FileCheck2 size={20} aria-hidden />
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate font-medium">{file.filename}</p>
              <p className="text-sm text-muted">{fileSummary(file)}</p>
            </div>
            <button
              type="button"
              onClick={reset}
              aria-label="Choose a different file"
              title="Choose a different file"
              className="btn-ghost ml-auto flex h-9 w-9 shrink-0 items-center justify-center text-muted transition-colors hover:text-foreground"
            >
              <X size={15} aria-hidden />
            </button>
          </div>
          {inputUrl && kind === "audio" && (
            <audio src={inputUrl} controls preload="metadata" className="mb-7 w-full" />
          )}
          {controls({ file, busy, run, inputUrl, sourceFile })}
        </div>
      )}
    </ToolShell>
  );
}
